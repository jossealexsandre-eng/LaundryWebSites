import type { Prisma, PrismaClient, TurnaroundGroup } from "@prisma/client";
import { DomainError } from "@/lib/auth-guard";
import { multiplyQtyByRupiahHalfUp, toHundredths } from "@/lib/domain/pricing";
import {
  addDaysToDateKey,
  getDayOfWeekFromDateKey,
  getStoreDateKey,
  getStoreDayUtcRange,
  getStoreTimeHHMM,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface TurnaroundPackageDto {
  id: string;
  code: string;
  name: string;
  durationLabel: string;
  displayName: string;
  group: TurnaroundGroup;
  durationUnit: "DAYS" | "HOURS";
  durationValue: number;
  pricePerKg: number;
  isRecommended: boolean;
  eligibleServiceIds: string[] | null; // null = semua layanan KG aktif
  maxWeightKg: number | null;
  slotQuota: number;
  lastOrderTime: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductionSlotDto {
  id: string;
  packageId: string;
  packageCode: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  quota: number;
  usedCount: number;
  remaining: number;
  isBlocked: boolean;
  isAvailable: boolean;
  estimatedReadyAt: string; // ISO UTC
}

export interface AlternativePackageSuggestion {
  code: string;
  displayName: string;
  durationLabel: string;
  group: TurnaroundGroup;
  pricePerKg: number;
  estimatedSubtotal: number;
  estimatedReadyAt: string;
  firstSlotId: string | null;
}

export interface TurnaroundAvailabilityResult {
  packageCode: string;
  displayName: string;
  available: boolean;
  reason?: string;
  reasonCode?:
    | "INELIGIBLE_SERVICE"
    | "OVER_MAX_WEIGHT"
    | "STORE_CLOSED"
    | "PAST_CUTOFF_OR_CLOSING"
    | "SLOT_FULL";
  requestedDate: string;
  timezone: string;
  availableSlots: ProductionSlotDto[];
  nextSlots: ProductionSlotDto[];
  alternativePackages: AlternativePackageSuggestion[];
  estimatedReadyAt: string | null;
}

export const DEFAULT_TURNAROUND_PACKAGES: Array<{
  code: string;
  name: string;
  durationLabel: string;
  displayName: string;
  group: TurnaroundGroup;
  durationUnit: "DAYS" | "HOURS";
  durationValue: number;
  pricePerKg: number;
  isRecommended: boolean;
  maxWeightKg: number | null;
  slotQuota: number;
  lastOrderTime: string | null;
  sortOrder: number;
}> = [
  {
    code: "HEMAT_3D",
    name: "Hemat",
    durationLabel: "3 Hari",
    displayName: "Hemat · 3 Hari",
    group: "DAILY",
    durationUnit: "DAYS",
    durationValue: 3,
    pricePerKg: 7000,
    isRecommended: false,
    maxWeightKg: null,
    slotQuota: 30,
    lastOrderTime: null,
    sortOrder: 1,
  },
  {
    code: "REGULER_2D",
    name: "Reguler",
    durationLabel: "2 Hari",
    displayName: "Reguler · 2 Hari",
    group: "DAILY",
    durationUnit: "DAYS",
    durationValue: 2,
    pricePerKg: 8000,
    isRecommended: true,
    maxWeightKg: null,
    slotQuota: 30,
    lastOrderTime: null,
    sortOrder: 2,
  },
  {
    code: "EKSPRES_1D",
    name: "Ekspres",
    durationLabel: "1 Hari",
    displayName: "Ekspres · 1 Hari",
    group: "DAILY",
    durationUnit: "DAYS",
    durationValue: 1,
    pricePerKg: 10000,
    isRecommended: false,
    maxWeightKg: null,
    slotQuota: 20,
    lastOrderTime: "17:00",
    sortOrder: 3,
  },
  {
    code: "KILAT_5H",
    name: "Kilat",
    durationLabel: "5 Jam",
    displayName: "Kilat · 5 Jam",
    group: "EXPRESS_HOURLY",
    durationUnit: "HOURS",
    durationValue: 5,
    pricePerKg: 30000,
    isRecommended: false,
    maxWeightKg: 10.0,
    slotQuota: 3,
    lastOrderTime: "15:00",
    sortOrder: 4,
  },
  {
    code: "KILAT_1H",
    name: "Kilat",
    durationLabel: "1 Jam",
    displayName: "Kilat · 1 Jam",
    group: "EXPRESS_HOURLY",
    durationUnit: "HOURS",
    durationValue: 1,
    pricePerKg: 50000,
    isRecommended: false,
    maxWeightKg: 5.0,
    slotQuota: 2,
    lastOrderTime: "19:00",
    sortOrder: 5,
  },
];

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function storeWallTimeToUtc(
  dateKey: string,
  hhmm: string,
  timeZone: string
): Date {
  const { startUtc } = getStoreDayUtcRange(dateKey, timeZone);
  const minutes = parseHHMMToMinutes(hhmm);
  return new Date(startUtc.getTime() + minutes * 60_000);
}

export interface StoreScheduleContext {
  timezone: string;
  operatingHours: Array<{
    dayOfWeek: number;
    isOpen: boolean;
    openTime: string;
    closeTime: string;
  }>;
  holidays: Array<{ holidayDate: string; reason: string }>;
}

export function getStoreOpenWindow(
  dateKey: string,
  schedule: StoreScheduleContext
): {
  isOpen: boolean;
  reason?: string;
  openMinutes: number;
  closeMinutes: number;
  openTime: string;
  closeTime: string;
} {
  const holiday = schedule.holidays.find((h) => h.holidayDate === dateKey);
  if (holiday) {
    return {
      isOpen: false,
      reason: `Gerai tutup pada ${dateKey} (${holiday.reason}).`,
      openMinutes: 0,
      closeMinutes: 0,
      openTime: "08:00",
      closeTime: "20:00",
    };
  }
  const dow = getDayOfWeekFromDateKey(dateKey);
  const rule = schedule.operatingHours.find((h) => h.dayOfWeek === dow);
  if (rule && !rule.isOpen) {
    return {
      isOpen: false,
      reason: "Gerai tidak beroperasi pada hari tersebut.",
      openMinutes: 0,
      closeMinutes: 0,
      openTime: rule.openTime,
      closeTime: rule.closeTime,
    };
  }
  const openTime = rule?.openTime || "08:00";
  const closeTime = rule?.closeTime || "20:00";
  return {
    isOpen: true,
    openMinutes: parseHHMMToMinutes(openTime),
    closeMinutes: parseHHMMToMinutes(closeTime),
    openTime,
    closeTime,
  };
}

/**
 * Pure operational-hours completion calculator:
 * - HOURS (Kilat 5 Jam, Kilat 1 Jam): starts at `startAt`. If the store is open
 *   throughout [start, start + duration], returns exact `start + duration`
 *   (e.g., 10:00 + 5 jam = 15:00 when store open 08:00-20:00). If remaining
 *   open hours today are insufficient, rolls remaining production minutes
 *   onto the next open operating day(s).
 * - DAYS (Hemat 3 Hari, Reguler 2 Hari, Ekspres 1 Hari): counts `durationValue`
 *   open operating days forward, skipping closed weekdays & store holidays.
 */
export function computeEstimatedReadyAt(params: {
  startAt: Date;
  durationUnit: "DAYS" | "HOURS";
  durationValue: number;
  schedule: StoreScheduleContext;
}): Date {
  const { startAt, durationUnit, durationValue, schedule } = params;
  const tz = schedule.timezone || "Asia/Jakarta";
  let cursorDate = getStoreDateKey(startAt, tz);
  let cursorMin = parseHHMMToMinutes(getStoreTimeHHMM(startAt, tz));

  if (durationUnit === "HOURS") {
    let remainingMin = Math.max(1, durationValue) * 60;

    for (let guard = 0; guard < 60 && remainingMin > 0; guard++) {
      const win = getStoreOpenWindow(cursorDate, schedule);
      if (!win.isOpen || cursorMin >= win.closeMinutes) {
        cursorDate = addDaysToDateKey(cursorDate, 1);
        const nextWin = getStoreOpenWindow(cursorDate, schedule);
        cursorMin = nextWin.openMinutes;
        continue;
      }

      const effectiveStart = Math.max(cursorMin, win.openMinutes);
      const availToday = win.closeMinutes - effectiveStart;
      if (remainingMin <= availToday) {
        return storeWallTimeToUtc(
          cursorDate,
          formatMinutesToHHMM(effectiveStart + remainingMin),
          tz
        );
      }

      remainingMin -= availToday;
      cursorDate = addDaysToDateKey(cursorDate, 1);
      const nextWin = getStoreOpenWindow(cursorDate, schedule);
      cursorMin = nextWin.openMinutes;
    }

    return new Date(startAt.getTime() + durationValue * 3600_000);
  }

  // DAILY packages follow store operating days (skipping closed days & holidays)
  let remainingDays = Math.max(1, durationValue);
  let targetTimeMin = cursorMin;

  for (let guard = 0; guard < 60 && remainingDays > 0; guard++) {
    cursorDate = addDaysToDateKey(cursorDate, 1);
    const win = getStoreOpenWindow(cursorDate, schedule);
    if (!win.isOpen) continue;
    remainingDays--;
    if (remainingDays === 0) {
      targetTimeMin = Math.max(
        win.openMinutes,
        Math.min(win.closeMinutes, targetTimeMin)
      );
      return storeWallTimeToUtc(
        cursorDate,
        formatMinutesToHHMM(targetTimeMin),
        tz
      );
    }
  }

  return new Date(startAt.getTime() + durationValue * 24 * 3600_000);
}

export function serializeTurnaroundPackage(pkg: {
  id: string;
  code: string;
  name: string;
  durationLabel: string;
  displayName: string;
  group: TurnaroundGroup;
  durationUnit: string;
  durationValue: number;
  pricePerKg: number;
  isRecommended: boolean;
  eligibleServiceIdsJson: string | null;
  maxWeightKg: unknown;
  slotQuota: number;
  lastOrderTime: string | null;
  sortOrder: number;
  isActive: boolean;
}): TurnaroundPackageDto {
  let eligibleServiceIds: string[] | null = null;
  if (pkg.eligibleServiceIdsJson) {
    try {
      const parsed = JSON.parse(pkg.eligibleServiceIdsJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        eligibleServiceIds = parsed.map(String);
      }
    } catch {
      eligibleServiceIds = null;
    }
  }

  return {
    id: pkg.id,
    code: pkg.code,
    name: pkg.name,
    durationLabel: pkg.durationLabel,
    displayName: pkg.displayName,
    group: pkg.group,
    durationUnit: pkg.durationUnit === "HOURS" ? "HOURS" : "DAYS",
    durationValue: pkg.durationValue,
    pricePerKg: pkg.pricePerKg,
    isRecommended: pkg.isRecommended,
    eligibleServiceIds,
    maxWeightKg: pkg.maxWeightKg != null ? Number(pkg.maxWeightKg) : null,
    slotQuota: pkg.slotQuota,
    lastOrderTime: pkg.lastOrderTime,
    sortOrder: pkg.sortOrder,
    isActive: pkg.isActive,
  };
}

export async function ensureDefaultTurnaroundPackages(
  db: DbClient = prisma
): Promise<TurnaroundPackageDto[]> {
  const count = await db.turnaroundPackage.count();
  if (count === 0) {
    await db.turnaroundPackage.createMany({
      data: DEFAULT_TURNAROUND_PACKAGES.map((p) => ({
        ...p,
        isActive: true,
      })),
      skipDuplicates: true,
    });
  }
  const rows = await db.turnaroundPackage.findMany({
    orderBy: [{ sortOrder: "asc" }, { pricePerKg: "asc" }],
  });
  return rows.map(serializeTurnaroundPackage);
}

export async function getActiveTurnaroundPackages(
  db: DbClient = prisma
): Promise<TurnaroundPackageDto[]> {
  const all = await ensureDefaultTurnaroundPackages(db);
  return all.filter((p) => p.isActive);
}

export async function getStoreScheduleContext(
  db: DbClient = prisma
): Promise<StoreScheduleContext> {
  const setting = await db.storeSetting.findUnique({
    where: { id: "default" },
    include: {
      operatingHours: true,
      holidays: true,
    },
  });
  return {
    timezone: setting?.timezone || "Asia/Jakarta",
    operatingHours: setting?.operatingHours ?? [
      { dayOfWeek: 0, isOpen: true, openTime: "09:00", closeTime: "17:00" },
      { dayOfWeek: 1, isOpen: true, openTime: "08:00", closeTime: "20:00" },
      { dayOfWeek: 2, isOpen: true, openTime: "08:00", closeTime: "20:00" },
      { dayOfWeek: 3, isOpen: true, openTime: "08:00", closeTime: "20:00" },
      { dayOfWeek: 4, isOpen: true, openTime: "08:00", closeTime: "20:00" },
      { dayOfWeek: 5, isOpen: true, openTime: "08:00", closeTime: "20:00" },
      { dayOfWeek: 6, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    ],
    holidays:
      setting?.holidays.map((h) => ({
        holidayDate: h.holidayDate,
        reason: h.reason,
      })) ?? [],
  };
}

function buildWindowsForPackageOnDate(
  pkg: TurnaroundPackageDto,
  openMin: number,
  closeMin: number
): Array<{ startTime: string; endTime: string }> {
  const cutoffMin = pkg.lastOrderTime
    ? Math.min(closeMin, parseHHMMToMinutes(pkg.lastOrderTime))
    : closeMin;

  if (pkg.durationUnit === "HOURS") {
    const durMin = pkg.durationValue * 60;
    const stepMin = pkg.durationValue <= 1 ? 60 : 120;
    const windows: Array<{ startTime: string; endTime: string }> = [];

    for (let start = openMin; start + durMin <= closeMin; start += stepMin) {
      if (start > cutoffMin) break;
      windows.push({
        startTime: formatMinutesToHHMM(start),
        endTime: formatMinutesToHHMM(start + durMin),
      });
    }
    return windows;
  }

  // Daily batch intake slot for store production
  const endCutoff = pkg.lastOrderTime
    ? formatMinutesToHHMM(Math.min(closeMin, parseHHMMToMinutes(pkg.lastOrderTime)))
    : formatMinutesToHHMM(closeMin);

  if (parseHHMMToMinutes(endCutoff) <= openMin) return [];
  return [
    {
      startTime: formatMinutesToHHMM(openMin),
      endTime: endCutoff,
    },
  ];
}

export async function getProductionSlotsForDate(params: {
  pkg: TurnaroundPackageDto;
  slotDate: string;
  schedule: StoreScheduleContext;
  now?: Date;
  db?: DbClient;
  includeUnavailable?: boolean;
}): Promise<{
  isOpen: boolean;
  closedReason?: string;
  slots: ProductionSlotDto[];
}> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const tz = params.schedule.timezone;
  const todayKey = getStoreDateKey(now, tz);
  const nowMin = parseHHMMToMinutes(getStoreTimeHHMM(now, tz));

  if (params.slotDate < todayKey) {
    return {
      isOpen: false,
      closedReason: "Tanggal produksi sudah terlewat.",
      slots: [],
    };
  }

  const win = getStoreOpenWindow(params.slotDate, params.schedule);
  if (!win.isOpen) {
    return {
      isOpen: false,
      closedReason: win.reason,
      slots: [],
    };
  }

  const expectedWindows = buildWindowsForPackageOnDate(
    params.pkg,
    win.openMinutes,
    win.closeMinutes
  );

  if (expectedWindows.length > 0) {
    await db.productionSlot.createMany({
      data: expectedWindows.map((w) => ({
        packageId: params.pkg.id,
        slotDate: params.slotDate,
        startTime: w.startTime,
        endTime: w.endTime,
        quota: params.pkg.slotQuota,
      })),
      skipDuplicates: true,
    });
  }

  const rows = await db.productionSlot.findMany({
    where: {
      packageId: params.pkg.id,
      slotDate: params.slotDate,
    },
    orderBy: { startTime: "asc" },
  });

  const cutoffMin = params.pkg.lastOrderTime
    ? Math.min(win.closeMinutes, parseHHMMToMinutes(params.pkg.lastOrderTime))
    : win.closeMinutes;

  const mapped: ProductionSlotDto[] = rows.map((r) => {
    const startMin = parseHHMMToMinutes(r.startTime);
    const endMin = parseHHMMToMinutes(r.endTime);
    const remaining = Math.max(0, r.quota - r.usedCount);

    let pastCutoff = false;
    if (params.slotDate === todayKey) {
      if (params.pkg.durationUnit === "HOURS") {
        // Must have full duration remaining before store close AND start slot not passed
        const durMin = params.pkg.durationValue * 60;
        const notEnoughTimeBeforeClose = nowMin + durMin > win.closeMinutes;
        const slotAlreadyStarted = startMin < nowMin;
        const pastLastOrder = nowMin > cutoffMin;
        pastCutoff =
          notEnoughTimeBeforeClose || slotAlreadyStarted || pastLastOrder;
      } else {
        pastCutoff = nowMin >= endMin || nowMin > cutoffMin;
      }
    }

    const startUtc =
      params.slotDate === todayKey && params.pkg.durationUnit === "DAYS"
        ? new Date(
            Math.max(
              now.getTime(),
              storeWallTimeToUtc(params.slotDate, r.startTime, tz).getTime()
            )
          )
        : storeWallTimeToUtc(params.slotDate, r.startTime, tz);

    const readyDate = computeEstimatedReadyAt({
      startAt: startUtc,
      durationUnit: params.pkg.durationUnit,
      durationValue: params.pkg.durationValue,
      schedule: params.schedule,
    });

    const isAvailable = !r.isBlocked && remaining > 0 && !pastCutoff;
    return {
      id: r.id,
      packageId: r.packageId,
      packageCode: params.pkg.code,
      slotDate: r.slotDate,
      startTime: r.startTime,
      endTime: r.endTime,
      quota: r.quota,
      usedCount: r.usedCount,
      remaining,
      isBlocked: r.isBlocked,
      isAvailable,
      estimatedReadyAt: readyDate.toISOString(),
    };
  });

  return {
    isOpen: true,
    slots: params.includeUnavailable ? mapped : mapped.filter((s) => s.isAvailable),
  };
}

export async function findNextProductionSlots(params: {
  pkg: TurnaroundPackageDto;
  fromDate: string;
  schedule: StoreScheduleContext;
  now?: Date;
  excludeSlotId?: string;
  maxResults?: number;
  db?: DbClient;
}): Promise<ProductionSlotDto[]> {
  const limit = params.maxResults ?? 4;
  const out: ProductionSlotDto[] = [];

  for (let offset = 0; offset < 10 && out.length < limit; offset++) {
    const dKey = addDaysToDateKey(params.fromDate, offset);
    const res = await getProductionSlotsForDate({
      pkg: params.pkg,
      slotDate: dKey,
      schedule: params.schedule,
      now: params.now,
      db: params.db,
    });
    if (!res.isOpen) continue;
    for (const s of res.slots) {
      if (s.id === params.excludeSlotId) continue;
      if (s.isAvailable) {
        out.push(s);
        if (out.length >= limit) break;
      }
    }
  }
  return out;
}

/**
 * Checks live availability of a selected turnaround package (including Kilat 1 Jam & 5 Jam):
 * - Eligible services
 * - Max weight cap
 * - Store operating hours, holidays, closing time & last-order cutoff
 * - Live production slot quota
 * Returns next available slots AND alternative packages with calculated prices so
 * customer can explicitly approve switching packages.
 */
export async function checkTurnaroundAvailability(params: {
  packageCode: string;
  serviceIds: string[];
  estimatedWeightKg: number;
  billableWeightKg?: number;
  requestedDate?: string;
  now?: Date;
  db?: DbClient;
}): Promise<TurnaroundAvailabilityResult> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const [packages, schedule] = await Promise.all([
    getActiveTurnaroundPackages(db),
    getStoreScheduleContext(db),
  ]);

  const tz = schedule.timezone;
  const todayKey = getStoreDateKey(now, tz);
  const requestedDate =
    params.requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(params.requestedDate)
      ? params.requestedDate
      : todayKey;

  const pkg = packages.find((p) => p.code === params.packageCode);
  if (!pkg) {
    throw new DomainError("Paket waktu pengerjaan tidak ditemukan atau nonaktif.", {
      status: 404,
      code: "TURNAROUND_NOT_FOUND",
    });
  }

  const billableKg = Math.max(
    params.billableWeightKg ?? params.estimatedWeightKg,
    0.1
  );
  const billableH = toHundredths(billableKg);

  // Helper to compute alternative packages with prices
  const buildAlternatives = async (): Promise<AlternativePackageSuggestion[]> => {
    const alts: AlternativePackageSuggestion[] = [];
    for (const other of packages) {
      if (other.code === pkg.code) continue;
      if (
        other.eligibleServiceIds &&
        params.serviceIds.some((sid) => !other.eligibleServiceIds!.includes(sid))
      ) {
        continue;
      }
      if (
        other.maxWeightKg != null &&
        params.estimatedWeightKg > other.maxWeightKg
      ) {
        continue;
      }

      const nextForOther = await findNextProductionSlots({
        pkg: other,
        fromDate: requestedDate,
        schedule,
        now,
        maxResults: 1,
        db,
      });
      const first = nextForOther[0];
      const fallbackReady = computeEstimatedReadyAt({
        startAt: now,
        durationUnit: other.durationUnit,
        durationValue: other.durationValue,
        schedule,
      }).toISOString();

      alts.push({
        code: other.code,
        displayName: other.displayName,
        durationLabel: other.durationLabel,
        group: other.group,
        pricePerKg: other.pricePerKg,
        estimatedSubtotal: multiplyQtyByRupiahHalfUp(
          billableH,
          other.pricePerKg
        ),
        estimatedReadyAt: first?.estimatedReadyAt ?? fallbackReady,
        firstSlotId: first?.id ?? null,
      });
    }
    return alts;
  };

  // 1. Check service eligibility
  if (
    pkg.eligibleServiceIds &&
    params.serviceIds.some((sid) => !pkg.eligibleServiceIds!.includes(sid))
  ) {
    return {
      packageCode: pkg.code,
      displayName: pkg.displayName,
      available: false,
      reasonCode: "INELIGIBLE_SERVICE",
      reason: `Layanan yang dipilih belum memenuhi syarat untuk ${pkg.displayName}. Pilih paket lain di bawah ini jika ingin melanjutkan.`,
      requestedDate,
      timezone: tz,
      availableSlots: [],
      nextSlots: [],
      alternativePackages: await buildAlternatives(),
      estimatedReadyAt: null,
    };
  }

  // 2. Check max weight limit
  if (
    pkg.maxWeightKg != null &&
    params.estimatedWeightKg > pkg.maxWeightKg
  ) {
    return {
      packageCode: pkg.code,
      displayName: pkg.displayName,
      available: false,
      reasonCode: "OVER_MAX_WEIGHT",
      reason: `Perkiraan berat ${params.estimatedWeightKg.toFixed(2).replace(".", ",")} kg melebihi batas maksimal ${pkg.maxWeightKg.toFixed(2).replace(".", ",")} kg untuk ${pkg.displayName}.`,
      requestedDate,
      timezone: tz,
      availableSlots: [],
      nextSlots: [],
      alternativePackages: await buildAlternatives(),
      estimatedReadyAt: null,
    };
  }

  // 3. Check store open / closing / cutoff / production slot quota on requestedDate
  const dayRes = await getProductionSlotsForDate({
    pkg,
    slotDate: requestedDate,
    schedule,
    now,
    db,
    includeUnavailable: true,
  });

  if (!dayRes.isOpen) {
    const nextSlots = await findNextProductionSlots({
      pkg,
      fromDate: addDaysToDateKey(requestedDate, 1),
      schedule,
      now,
      maxResults: 4,
      db,
    });
    return {
      packageCode: pkg.code,
      displayName: pkg.displayName,
      available: false,
      reasonCode: "STORE_CLOSED",
      reason: dayRes.closedReason || "Gerai tutup pada tanggal yang dipilih.",
      requestedDate,
      timezone: tz,
      availableSlots: [],
      nextSlots,
      alternativePackages: await buildAlternatives(),
      estimatedReadyAt: nextSlots[0]?.estimatedReadyAt ?? null,
    };
  }

  const openSlots = dayRes.slots.filter((s) => s.isAvailable);

  if (openSlots.length === 0) {
    const win = getStoreOpenWindow(requestedDate, schedule);
    const nowMin = parseHHMMToMinutes(getStoreTimeHHMM(now, tz));
    const durMin =
      pkg.durationUnit === "HOURS" ? pkg.durationValue * 60 : 60;
    const cutoffMin = pkg.lastOrderTime
      ? Math.min(win.closeMinutes, parseHHMMToMinutes(pkg.lastOrderTime))
      : win.closeMinutes;

    const isCutoffOrClosing =
      requestedDate === todayKey &&
      (nowMin + durMin > win.closeMinutes || nowMin > cutoffMin);

    const nextSlots = await findNextProductionSlots({
      pkg,
      fromDate: addDaysToDateKey(requestedDate, 1),
      schedule,
      now,
      maxResults: 4,
      db,
    });

    return {
      packageCode: pkg.code,
      displayName: pkg.displayName,
      available: false,
      reasonCode: isCutoffOrClosing ? "PAST_CUTOFF_OR_CLOSING" : "SLOT_FULL",
      reason: isCutoffOrClosing
        ? `Waktu sebelum gerai tutup (${win.closeTime}) tidak mencukupi atau melewati batas pemesanan ${pkg.lastOrderTime || win.closeTime} untuk ${pkg.displayName}.`
        : `Kuota produksi ${pkg.displayName} pada ${requestedDate} sudah penuh. Pilih slot berikutnya atau ganti paket dengan persetujuan Anda.`,
      requestedDate,
      timezone: tz,
      availableSlots: [],
      nextSlots,
      alternativePackages: await buildAlternatives(),
      estimatedReadyAt: nextSlots[0]?.estimatedReadyAt ?? null,
    };
  }

  return {
    packageCode: pkg.code,
    displayName: pkg.displayName,
    available: true,
    requestedDate,
    timezone: tz,
    availableSlots: openSlots,
    nextSlots: openSlots.slice(0, 4),
    alternativePackages: [],
    estimatedReadyAt: openSlots[0]!.estimatedReadyAt,
  };
}

/**
 * Atomically reserves 1 production slot unit inside an active Prisma transaction.
 */
export async function reserveProductionSlotAtomic(
  tx: Prisma.TransactionClient,
  params: {
    productionSlotId: string;
    expectedPackageId: string;
  }
) {
  const slot = await tx.productionSlot.findUnique({
    where: { id: params.productionSlotId },
    include: { package: true },
  });
  if (!slot || slot.packageId !== params.expectedPackageId) {
    throw new DomainError("Slot produksi tidak ditemukan atau tidak sesuai paket.", {
      status: 404,
      code: "PRODUCTION_SLOT_NOT_FOUND",
    });
  }

  const affected = await tx.$executeRaw`
    UPDATE "production_slots"
    SET "usedCount" = "usedCount" + 1, "updatedAt" = NOW()
    WHERE "id" = ${slot.id}
      AND "isBlocked" = false
      AND "usedCount" < "quota"
  `;

  if (Number(affected) !== 1) {
    const schedule = await getStoreScheduleContext(tx);
    const pkgDto = serializeTurnaroundPackage(slot.package);
    const nextSlots = await findNextProductionSlots({
      pkg: pkgDto,
      fromDate: slot.slotDate,
      schedule,
      excludeSlotId: slot.id,
      maxResults: 4,
    });
    throw new DomainError(
      `Kuota produksi ${slot.package.displayName} untuk slot ${slot.startTime}–${slot.endTime} baru saja penuh. Pilih slot berikutnya atau setujui paket lain.`,
      {
        status: 409,
        code: "PRODUCTION_SLOT_FULL",
        details: { nextSlots },
      }
    );
  }

  return slot;
}

export async function releaseProductionSlotReservationAtomic(
  tx: Prisma.TransactionClient,
  reservationId: string
): Promise<void> {
  const res = await tx.productionSlotReservation.findUnique({
    where: { id: reservationId },
  });
  if (!res || res.status !== "ACTIVE") return;

  const updated = await tx.productionSlotReservation.updateMany({
    where: { id: reservationId, status: "ACTIVE" },
    data: { status: "RELEASED", releasedAt: new Date() },
  });

  if (updated.count === 1) {
    await tx.$executeRaw`
      UPDATE "production_slots"
      SET "usedCount" = GREATEST("usedCount" - 1, 0), "updatedAt" = NOW()
      WHERE "id" = ${res.productionSlotId}
    `;
  }
}
