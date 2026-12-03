import { getStoreDateKey, getStoreDayUtcRange } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export interface ReportFilter {
  mode: "day" | "month" | "range";
  date?: string; // YYYY-MM-DD (for mode="day")
  month?: string; // YYYY-MM (for mode="month")
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
}

export interface ReportLedgerRow {
  orderId: string;
  orderNumber: string;
  customerName: string;
  createdAt: string;
  laundryStatus: string;
  paymentMethod: string;
  paymentStatus: string;
  totalKg: number;
  finalTotal: number;
  cashReceived: number;
  cashReceivedAt: string | null;
  digitalVerified: number;
  digitalPaidAt: string | null;
  unpaidOutstanding: number;
}

export interface OwnerReportResult {
  timezone: string;
  startDateKey: string;
  endDateKey: string;
  summary: {
    ordersCreatedCount: number;
    totalKgProcessed: number;
    cashReceivedTotal: number;
    digitalVerifiedTotal: number;
    totalFundsReceived: number;
    unpaidBillsTotal: number;
    unpaidBillsCount: number;
    correctionsNetTotal: number;
    correctionsCount: number;
  };
  rows: ReportLedgerRow[];
  corrections: Array<{
    id: string;
    orderId: string;
    orderNumber: string;
    correctionType: string;
    amount: number;
    reason: string;
    recordedByName: string;
    effectiveAt: string;
  }>;
}

export function resolveReportDateRange(
  filter: ReportFilter,
  timeZone: string
): { startDateKey: string; endDateKey: string; startUtc: Date; endUtc: Date } {
  const todayKey = getStoreDateKey(new Date(), timeZone);
  let startDateKey = todayKey;
  let endDateKey = todayKey;

  if (filter.mode === "day" && filter.date && /^\d{4}-\d{2}-\d{2}$/.test(filter.date)) {
    startDateKey = filter.date;
    endDateKey = filter.date;
  } else if (filter.mode === "month") {
    const ym =
      filter.month && /^\d{4}-\d{2}$/.test(filter.month)
        ? filter.month
        : todayKey.slice(0, 7);
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
    startDateKey = `${ym}-01`;
    endDateKey = `${ym}-${String(lastDay).padStart(2, "0")}`;
  } else if (
    filter.mode === "range" &&
    filter.from &&
    filter.to &&
    /^\d{4}-\d{2}-\d{2}$/.test(filter.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(filter.to)
  ) {
    startDateKey = filter.from <= filter.to ? filter.from : filter.to;
    endDateKey = filter.from <= filter.to ? filter.to : filter.from;
  }

  const { startUtc } = getStoreDayUtcRange(startDateKey, timeZone);
  const { endUtc } = getStoreDayUtcRange(endDateKey, timeZone);

  return { startDateKey, endDateKey, startUtc, endUtc };
}

/**
 * Generates owner financial & operational summary using exact business accounting rules:
 * - Orders count uses order `createdAt` within store timezone day bounds.
 * - Cash received uses `CashReceipt.receivedAt` within store timezone day bounds.
 * - Digital verified uses `PaymentAttempt.paidAt` (status = PAID) within store timezone day bounds.
 * - Corrections are listed & summed separately via `PaymentCorrection.effectiveAt`.
 * - Screen table & CSV export share this EXACT function & dataset!
 */
export async function generateOwnerReport(
  filter: ReportFilter
): Promise<OwnerReportResult> {
  const setting = await prisma.storeSetting.findUnique({
    where: { id: "default" },
  });
  const timezone = setting?.timezone || "Asia/Jakarta";
  const { startDateKey, endDateKey, startUtc, endUtc } = resolveReportDateRange(
    filter,
    timezone
  );

  const [ordersCreated, cashReceipts, paidAttempts, corrections] =
    await Promise.all([
      prisma.order.findMany({
        where: {
          createdAt: { gte: startUtc, lt: endUtc },
        },
        include: {
          items: true,
          cashReceipt: true,
          paymentAttempts: { where: { status: "PAID" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cashReceipt.findMany({
        where: {
          receivedAt: { gte: startUtc, lt: endUtc },
        },
        include: {
          order: { include: { items: true } },
        },
        orderBy: { receivedAt: "desc" },
      }),
      prisma.paymentAttempt.findMany({
        where: {
          status: "PAID",
          paidAt: { gte: startUtc, lt: endUtc },
        },
        include: {
          order: { include: { items: true } },
        },
        orderBy: { paidAt: "desc" },
      }),
      prisma.paymentCorrection.findMany({
        where: {
          effectiveAt: { gte: startUtc, lt: endUtc },
        },
        include: {
          order: { select: { orderNumber: true } },
        },
        orderBy: { effectiveAt: "desc" },
      }),
    ]);

  // Combine unique orders touched in this window (created OR cash received OR digital paid)
  const orderMap = new Map<string, ReportLedgerRow>();

  const kgFromItems = (
    items: Array<{
      pricingUnitSnapshot: string;
      actualQty: unknown;
      estimatedQty: unknown;
    }>
  ) =>
    items
      .filter((i) => i.pricingUnitSnapshot === "KG")
      .reduce((sum, i) => sum + Number(i.actualQty ?? i.estimatedQty ?? 0), 0);

  for (const o of ordersCreated) {
    const bill = o.finalTotal ?? o.estimatedTotal;
    const isUnpaid =
      o.laundryStatus !== "CANCELLED" &&
      o.laundryStatus !== "RETURNED_UNPROCESSED" &&
      o.paymentStatus !== "PAID_CASH" &&
      o.paymentStatus !== "PAID_DIGITAL" &&
      o.paymentStatus !== "VOID";

    orderMap.set(o.id, {
      orderId: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      createdAt: o.createdAt.toISOString(),
      laundryStatus: o.laundryStatus,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      totalKg: Number(kgFromItems(o.items).toFixed(2)),
      finalTotal: bill,
      cashReceived: 0,
      cashReceivedAt: null,
      digitalVerified: 0,
      digitalPaidAt: null,
      unpaidOutstanding: isUnpaid ? bill : 0,
    });
  }

  for (const cr of cashReceipts) {
    const existing = orderMap.get(cr.orderId);
    if (existing) {
      existing.cashReceived += cr.billAmount;
      existing.cashReceivedAt = cr.receivedAt.toISOString();
    } else {
      orderMap.set(cr.orderId, {
        orderId: cr.order.id,
        orderNumber: cr.order.orderNumber,
        customerName: cr.order.customerName,
        createdAt: cr.order.createdAt.toISOString(),
        laundryStatus: cr.order.laundryStatus,
        paymentMethod: cr.order.paymentMethod,
        paymentStatus: cr.order.paymentStatus,
        totalKg: Number(kgFromItems(cr.order.items).toFixed(2)),
        finalTotal: cr.order.finalTotal ?? cr.order.estimatedTotal,
        cashReceived: cr.billAmount,
        cashReceivedAt: cr.receivedAt.toISOString(),
        digitalVerified: 0,
        digitalPaidAt: null,
        unpaidOutstanding: 0,
      });
    }
  }

  for (const pa of paidAttempts) {
    const existing = orderMap.get(pa.orderId);
    if (existing) {
      existing.digitalVerified += pa.grossAmount;
      existing.digitalPaidAt = pa.paidAt?.toISOString() ?? null;
    } else {
      orderMap.set(pa.orderId, {
        orderId: pa.order.id,
        orderNumber: pa.order.orderNumber,
        customerName: pa.order.customerName,
        createdAt: pa.order.createdAt.toISOString(),
        laundryStatus: pa.order.laundryStatus,
        paymentMethod: pa.order.paymentMethod,
        paymentStatus: pa.order.paymentStatus,
        totalKg: Number(kgFromItems(pa.order.items).toFixed(2)),
        finalTotal: pa.order.finalTotal ?? pa.order.estimatedTotal,
        cashReceived: 0,
        cashReceivedAt: null,
        digitalVerified: pa.grossAmount,
        digitalPaidAt: pa.paidAt?.toISOString() ?? null,
        unpaidOutstanding: 0,
      });
    }
  }

  const rows = Array.from(orderMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  // Kg processed among orders created in period that reached weighing/processing/completion
  const totalKgProcessed = Number(
    ordersCreated
      .filter(
        (o) =>
          o.laundryStatus !== "CANCELLED" &&
          o.laundryStatus !== "RETURNED_UNPROCESSED"
      )
      .reduce((sum, o) => sum + kgFromItems(o.items), 0)
      .toFixed(2)
  );

  const cashReceivedTotal = cashReceipts.reduce(
    (sum, r) => sum + r.billAmount,
    0
  );
  const digitalVerifiedTotal = paidAttempts.reduce(
    (sum, a) => sum + a.grossAmount,
    0
  );
  const unpaidOrders = rows.filter((r) => r.unpaidOutstanding > 0);
  const unpaidBillsTotal = unpaidOrders.reduce(
    (sum, r) => sum + r.unpaidOutstanding,
    0
  );
  const correctionsNetTotal = corrections.reduce((sum, c) => sum + c.amount, 0);

  return {
    timezone,
    startDateKey,
    endDateKey,
    summary: {
      ordersCreatedCount: ordersCreated.length,
      totalKgProcessed,
      cashReceivedTotal,
      digitalVerifiedTotal,
      totalFundsReceived: cashReceivedTotal + digitalVerifiedTotal,
      unpaidBillsTotal,
      unpaidBillsCount: unpaidOrders.length,
      correctionsNetTotal,
      correctionsCount: corrections.length,
    },
    rows,
    corrections: corrections.map((c) => ({
      id: c.id,
      orderId: c.orderId,
      orderNumber: c.order.orderNumber,
      correctionType: c.correctionType,
      amount: c.amount,
      reason: c.reason,
      recordedByName: c.recordedByName,
      effectiveAt: c.effectiveAt.toISOString(),
    })),
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function serializeReportToCsv(report: OwnerReportResult): string {
  const header = [
    "Nomor Pesanan",
    "Pelanggan",
    "Tanggal Masuk (UTC)",
    "Status Cucian",
    "Metode Bayar",
    "Status Pembayaran",
    "Total Kg",
    "Nilai Tagihan (Rp)",
    "Kas Tunai Diterima (Rp)",
    "Tanggal Terima Tunai (UTC)",
    "Digital Terverifikasi (Rp)",
    "Tanggal Lunas Digital (UTC)",
    "Belum Lunas (Rp)",
  ];

  const lines = [header.map(escapeCsvCell).join(",")];

  for (const r of report.rows) {
    lines.push(
      [
        r.orderNumber,
        r.customerName,
        r.createdAt,
        r.laundryStatus,
        r.paymentMethod,
        r.paymentStatus,
        r.totalKg.toFixed(2),
        r.finalTotal,
        r.cashReceived,
        r.cashReceivedAt ?? "",
        r.digitalVerified,
        r.digitalPaidAt ?? "",
        r.unpaidOutstanding,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  lines.push("");
  lines.push(
    [
      "RINGKASAN",
      `${report.startDateKey} s/d ${report.endDateKey}`,
      `Zona: ${report.timezone}`,
      `Pesanan Masuk: ${report.summary.ordersCreatedCount}`,
      "",
      "",
      report.summary.totalKgProcessed.toFixed(2),
      "",
      report.summary.cashReceivedTotal,
      "",
      report.summary.digitalVerifiedTotal,
      "",
      report.summary.unpaidBillsTotal,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  if (report.corrections.length > 0) {
    lines.push("");
    lines.push("KOREKSI DANA TERPISAH");
    lines.push(
      ["Nomor Pesanan", "Jenis Koreksi", "Nominal (Rp)", "Alasan", "Petugas", "Waktu (UTC)"]
        .map(escapeCsvCell)
        .join(",")
    );
    for (const c of report.corrections) {
      lines.push(
        [
          c.orderNumber,
          c.correctionType,
          c.amount,
          c.reason,
          c.recordedByName,
          c.effectiveAt,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return `\uFEFF${lines.join("\r\n")}`;
}
