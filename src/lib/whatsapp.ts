import { formatDateTimeID, formatRupiah } from "@/lib/format";
import { LAUNDRY_STATUS_LABELS } from "@/lib/domain/status";
import type { FulfillmentMode, LaundryStatus, PaymentMethod, PaymentStatus } from "@prisma/client";

/**
 * Mengubah nomor ponsel Indonesia ke format internasional WhatsApp (62...).
 * Contoh: 0812-3456-7890 -> 6281234567890
 */
export function normalizeWhatsAppPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replaceAll(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

export interface OrderWhatsAppMessageInput {
  storeName: string;
  orderNumber: string;
  orderId: string;
  customerName: string;
  laundryStatus: LaundryStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  fulfillmentMode: FulfillmentMode;
  turnaroundName: string | null;
  finalTotal: number | null;
  estimatedTotal: number;
  estimatedReadyAt: string | null;
  timezone: string;
  origin: string;
  trackingToken: string | null;
  itemsSummary: string;
}

export type WhatsAppMessageKind = "WEIGH_QUOTE" | "READY" | "STATUS";

export function buildOrderWhatsAppHref(
  phone: string,
  kind: WhatsAppMessageKind,
  data: OrderWhatsAppMessageInput
): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (normalized.length < 10) return null;

  const base = data.origin.replace(/\/$/, "");
  const detailUrl = `${base}/akun/pesanan/${data.orderId}`;
  const trackUrl = data.trackingToken
    ? `${base}/lacak?token=${encodeURIComponent(data.trackingToken)}`
    : null;
  const totalText = formatRupiah(data.finalTotal ?? data.estimatedTotal);
  const readyText = data.estimatedReadyAt
    ? formatDateTimeID(data.estimatedReadyAt, data.timezone)
    : null;
  const statusLabel = LAUNDRY_STATUS_LABELS[data.laundryStatus] || data.laundryStatus;

  const lines: string[] = [`Halo Kak ${data.customerName}, ini dari ${data.storeName}.`];

  if (kind === "WEIGH_QUOTE") {
    lines.push(
      "",
      `Hasil timbang pesanan *${data.orderNumber}* sudah selesai:`,
      `• Layanan: ${data.itemsSummary}`,
      ...(data.turnaroundName ? [`• Paket: ${data.turnaroundName}`] : []),
      `• Tagihan final: *${totalText}*`,
      ...(readyText ? [`• Perkiraan siap di gerai: ${readyText}`] : []),
      "",
      `Silakan periksa rincian dan tekan *Setujui tagihan* agar cucian segera diproses:`,
      detailUrl
    );
  } else if (kind === "READY") {
    const handoverLine =
      data.fulfillmentMode === "PICKUP_DELIVERY"
        ? "Cucian siap diantar kurir ke alamat Anda."
        : "Cucian sudah siap diambil di gerai kami.";
    const payLine =
      data.paymentStatus === "PAID_DIGITAL" || data.paymentStatus === "PAID_CASH"
        ? "Status pembayaran: Lunas."
        : `Total tagihan: *${totalText}* (${data.paymentMethod === "CASH" ? "Tunai saat serah terima" : "Pembayaran digital"}).`;

    lines.push(
      "",
      `Kabar baik! Pesanan *${data.orderNumber}* sudah selesai dicuci.`,
      handoverLine,
      payLine,
      ...(trackUrl ? ["", `Pantau nota & status: ${trackUrl}`] : ["", `Detail pesanan: ${detailUrl}`])
    );
  } else {
    lines.push(
      "",
      `Update pesanan *${data.orderNumber}*:`,
      `• Status: *${statusLabel}*`,
      ...(data.turnaroundName ? [`• Paket: ${data.turnaroundName}`] : []),
      `• Total: ${totalText}`,
      ...(readyText ? [`• Perkiraan siap di gerai: ${readyText}`] : []),
      "",
      trackUrl ? `Lacak pesanan: ${trackUrl}` : `Detail pesanan: ${detailUrl}`
    );
  }

  return `https://wa.me/${normalized}?text=${encodeURIComponent(lines.join("\n"))}`;
}
