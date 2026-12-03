import type { Prisma, PrismaClient, TripType } from "@prisma/client";
import { DomainError } from "@/lib/auth-guard";
import {
  addDaysToDateKey,
  getDayOfWeekFromDateKey,
  getStoreDateKey,
  getStoreTimeHHMM,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AvailableSlotDto {
  id: string;
  zoneId: string;
  slotDate: string;
  tripType: TripType;
  startTime: string;
  endTime: string;
  capacity: number;
  reservedCount: number;
  remaining: number;
  isBlocked: boolean;
  isAvailable: boolean;
}

export async function checkDateOperationalStatus(
  slotDate: string,
  db: DbClient = prisma
): Promise<{
  isOpen: boolean;
  reason?: string;
  timezone: string;
  openTime?: string;
  closeTime?: string;
}> {
  const setting = await db.storeSetting.findUnique({
    where: { id: "default" },
    include: {
      operatingHours: true,
      holidays: true,
    },
  });

  const timezone = setting?.timezone || "Asia/Jakarta";
  const todayKey = getStoreDateKey(new Date(), timezone);
  if (slotDate < todayKey) {
    return {
      isOpen: false,
      reason: "Tanggal yang dipilih sudah terlewat.",
      timezone,
    };
  }

  const holiday = setting?.holidays.find((h) => h.holidayDate === slotDate);
  if (holiday) {
    return {
      isOpen: false,
      reason: `Gerai tutup pada tanggal tersebut (${holiday.reason}).`,
      timezone,
    };
  }

  const dayOfWeek = getDayOfWeekFromDateKey(slotDate);
  const hourRule = setting?.operatingHours.find(
    (h) => h.dayOfWeek === dayOfWeek
  );
  if (hourRule && !hourRule.isOpen) {
    return {
      isOpen: false,
      reason: "Gerai tidak beroperasi pada hari tersebut.",
      timezone,
    };
  }

  return {
    isOpen: true,
    timezone,
    openTime: hourRule?.openTime,
    closeTime: hourRule?.closeTime,
  };
}

/**
 * Ensures ScheduleSlot records exist for a given zone/date/tripType based on active SlotTemplates,
 * then returns live availability filtered by store operating hours, holidays, and current time.
 */
export async function getAvailableSlotsForDate(params: {
  zoneId: string;
  slotDate: string;
  tripType: TripType;
  db?: DbClient;
  includeFull?: boolean;
}): Promise<{
  isOpen: boolean;
  closedReason?: string;
  slots: AvailableSlotDto[];
}> {
  const db = params.db ?? prisma;
  const opStatus = await checkDateOperationalStatus(params.slotDate, db);
  if (!opStatus.isOpen) {
    return {
      isOpen: false,
      closedReason: opStatus.reason,
      slots: [],
    };
  }

  const templates = await db.slotTemplate.findMany({
    where: {
      zoneId: params.zoneId,
      tripType: params.tripType,
      isActive: true,
    },
    orderBy: { startTime: "asc" },
  });

  if (templates.length > 0) {
    await db.scheduleSlot.createMany({
      data: templates.map((t) => ({
        templateId: t.id,
        zoneId: t.zoneId,
        slotDate: params.slotDate,
        tripType: t.tripType,
        startTime: t.startTime,
        endTime: t.endTime,
        capacity: t.capacity,
      })),
      skipDuplicates: true,
    });
  }

  const slots = await db.scheduleSlot.findMany({
    where: {
      zoneId: params.zoneId,
      slotDate: params.slotDate,
      tripType: params.tripType,
    },
    orderBy: { startTime: "asc" },
  });

  const todayKey = getStoreDateKey(new Date(), opStatus.timezone);
  const currentHHMM = getStoreTimeHHMM(new Date(), opStatus.timezone);

  const mapped: AvailableSlotDto[] = slots
    .filter((s) => {
      if (opStatus.openTime && s.startTime < opStatus.openTime) return false;
      if (opStatus.closeTime && s.endTime > opStatus.closeTime) return false;
      return true;
    })
    .map((s) => {
      const remaining = Math.max(0, s.capacity - s.reservedCount);
      const isPastCutoff =
        params.slotDate === todayKey && s.endTime <= currentHHMM;
      const isAvailable = !s.isBlocked && remaining > 0 && !isPastCutoff;
      return {
        id: s.id,
        zoneId: s.zoneId,
        slotDate: s.slotDate,
        tripType: s.tripType,
        startTime: s.startTime,
        endTime: s.endTime,
        capacity: s.capacity,
        reservedCount: s.reservedCount,
        remaining,
        isBlocked: s.isBlocked,
        isAvailable,
      };
    });

  return {
    isOpen: true,
    slots: params.includeFull ? mapped : mapped.filter((s) => s.isAvailable),
  };
}

/**
 * Finds the next available slots across upcoming open days for a zone.
 */
export async function findAlternativeSlots(params: {
  zoneId: string;
  fromDate: string;
  tripType: TripType;
  excludeSlotId?: string;
  maxResults?: number;
  db?: DbClient;
}): Promise<AvailableSlotDto[]> {
  const results: AvailableSlotDto[] = [];
  const limit = params.maxResults ?? 4;

  for (let offset = 0; offset < 10 && results.length < limit; offset++) {
    const dateKey = addDaysToDateKey(params.fromDate, offset);
    const { isOpen, slots } = await getAvailableSlotsForDate({
      zoneId: params.zoneId,
      slotDate: dateKey,
      tripType: params.tripType,
      db: params.db,
    });
    if (!isOpen) continue;
    for (const slot of slots) {
      if (slot.id === params.excludeSlotId) continue;
      if (slot.isAvailable) {
        results.push(slot);
        if (results.length >= limit) break;
      }
    }
  }

  return results;
}

/**
 * Atomically reserves 1 capacity unit in `schedule_slots` using a guarded SQL UPDATE
 * inside an active Prisma transaction. Prevents overselling under concurrent bookings.
 */
export async function reserveSlotAtomic(
  tx: Prisma.TransactionClient,
  params: {
    slotId: string;
    expectedZoneId: string;
    expectedTripType: TripType;
  }
) {
  const slot = await tx.scheduleSlot.findUnique({
    where: { id: params.slotId },
  });

  if (!slot) {
    throw new DomainError("Slot jadwal tidak ditemukan.", {
      status: 404,
      code: "SLOT_NOT_FOUND",
    });
  }

  if (
    slot.zoneId !== params.expectedZoneId ||
    slot.tripType !== params.expectedTripType
  ) {
    throw new DomainError(
      "Slot yang dipilih tidak sesuai dengan wilayah atau jenis perjalanan.",
      { status: 400, code: "SLOT_MISMATCH" }
    );
  }

  const opStatus = await checkDateOperationalStatus(slot.slotDate, tx);
  if (!opStatus.isOpen) {
    throw new DomainError(
      opStatus.reason || "Tanggal slot tidak tersedia untuk operasional.",
      { status: 400, code: "STORE_CLOSED" }
    );
  }

  const affected = await tx.$executeRaw`
    UPDATE "schedule_slots"
    SET "reservedCount" = "reservedCount" + 1, "updatedAt" = NOW()
    WHERE "id" = ${slot.id}
      AND "isBlocked" = false
      AND "reservedCount" < "capacity"
  `;

  if (Number(affected) !== 1) {
    const alternatives = await findAlternativeSlots({
      zoneId: slot.zoneId,
      fromDate: slot.slotDate,
      tripType: slot.tripType,
      excludeSlotId: slot.id,
      maxResults: 4,
    });
    throw new DomainError(
      "Slot ini baru saja penuh oleh pesanan lain. Silakan pilih slot pengganti berikut, isian pesanan Anda tetap tersimpan.",
      {
        status: 409,
        code: "SLOT_FULL",
        details: { alternatives },
      }
    );
  }

  return slot;
}

/**
 * Atomically releases an active slot reservation and decrements `reservedCount`.
 */
export async function releaseSlotReservationAtomic(
  tx: Prisma.TransactionClient,
  reservationId: string
): Promise<void> {
  const reservation = await tx.slotReservation.findUnique({
    where: { id: reservationId },
  });
  if (!reservation || reservation.status !== "ACTIVE") {
    return;
  }

  const updated = await tx.slotReservation.updateMany({
    where: { id: reservationId, status: "ACTIVE" },
    data: { status: "RELEASED", releasedAt: new Date() },
  });

  if (updated.count === 1) {
    await tx.$executeRaw`
      UPDATE "schedule_slots"
      SET "reservedCount" = GREATEST("reservedCount" - 1, 0), "updatedAt" = NOW()
      WHERE "id" = ${reservation.slotId}
    `;
  }
}
