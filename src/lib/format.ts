export const DEFAULT_STORE_TIMEZONE = "Asia/Jakarta";

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(abs);
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatWeight(kg: number): string {
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kg)} kg`;
}

export function formatQty(qty: number, unit: "KG" | "ITEM"): string {
  if (unit === "KG") {
    return formatWeight(qty);
  }
  const isWhole = Math.abs(qty - Math.round(qty)) < 0.001;
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(qty);
  return `${formatted} potong`;
}

export function getStoreDateKey(
  date: Date = new Date(),
  timeZone: string = DEFAULT_STORE_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getStoreTimeHHMM(
  date: Date = new Date(),
  timeZone: string = DEFAULT_STORE_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export function getDayOfWeekFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return 1;
  // Use UTC noon to avoid any DST/timezone boundary shift
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatDateTimeID(
  date: Date | string | null | undefined,
  timeZone: string = DEFAULT_STORE_TIMEZONE
): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDateKeyID(dateKey: string | null | undefined): string {
  if (!dateKey) return "-";
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function getStoreDayUtcRange(
  dateKey: string,
  timeZone: string = DEFAULT_STORE_TIMEZONE
): { startUtc: Date; endUtc: Date } {
  // Compute timezone offset for Asia/Jakarta (+07:00), Asia/Makassar (+08:00), Asia/Jayapura (+09:00), or any IANA zone
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) {
    const now = new Date();
    return { startUtc: now, endUtc: now };
  }
  const offsetMinutes = getTimeZoneOffsetMinutes(
    new Date(Date.UTC(y, m - 1, d, 12, 0, 0)),
    timeZone
  );
  const startUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - offsetMinutes * 60_000);
  const endUtc = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0) - offsetMinutes * 60_000);
  return { startUtc, endUtc };
}

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour === "24" ? "0" : map.hour),
    Number(map.minute),
    Number(map.second)
  );
  return Math.round((asUtc - date.getTime()) / 60_000);
}

export const DAY_NAMES_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;
