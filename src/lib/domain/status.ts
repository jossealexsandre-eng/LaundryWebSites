import type {
  FulfillmentMode,
  LaundryStatus,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
} from "@prisma/client";

export const LAUNDRY_STATUS_LABELS: Record<LaundryStatus, string> = {
  SUBMITTED: "Diajukan",
  AWAITING_DROPOFF: "Menunggu antar ke gerai",
  PICKUP_CONFIRMED: "Jemput dikonfirmasi",
  PICKED_UP: "Dijemput kurir",
  RECEIVED_AT_STORE: "Diterima di gerai",
  AWAITING_APPROVAL: "Menunggu persetujuan",
  REVISION_REQUESTED: "Menunggu revisi tagihan",
  APPROVED: "Tagihan disetujui",
  IN_PROCESS: "Sedang diproses",
  READY_FOR_PICKUP: "Siap diambil",
  READY_FOR_DELIVERY: "Siap diantar",
  OUT_FOR_DELIVERY: "Dalam pengantaran",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  RETURNED_UNPROCESSED: "Dikembalikan tanpa diproses",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  ESTIMATED: "Estimasi",
  AWAITING_WEIGHING: "Menunggu penimbangan",
  PENDING_APPROVAL: "Menunggu persetujuan",
  UNPAID_CASH: "Tunai belum diterima",
  AWAITING_DIGITAL_PAYMENT: "Menunggu pembayaran digital",
  DIGITAL_PENDING: "Pembayaran digital tertunda",
  PAID_CASH: "Lunas tunai",
  PAID_DIGITAL: "Lunas digital",
  FAILED_OR_EXPIRED: "Pembayaran gagal / kedaluwarsa",
  REFUNDED_OR_ADJUSTED: "Ada koreksi dana",
  VOID: "Dibatalkan",
};

export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  UNSCHEDULED: "Belum dijadwalkan",
  SCHEDULED: "Terjadwal",
  CONFIRMED: "Dikonfirmasi",
  IN_TRANSIT: "Dalam perjalanan",
  COMPLETED: "Selesai",
  FAILED_ATTEMPT: "Gagal, perlu jadwal ulang",
  CANCELLED: "Dibatalkan",
};

export const PAYMENT_ATTEMPT_LABELS: Record<string, string> = {
  INITIATED: "Menunggu pelanggan menyelesaikan pembayaran",
  PENDING: "Menunggu penyelesaian pembayaran",
  PAID: "Pembayaran terverifikasi",
  DENIED: "Pembayaran ditolak",
  CANCELLED: "Pembayaran dibatalkan",
  EXPIRED: "Tautan pembayaran kedaluwarsa",
  FAILED: "Gagal membuat transaksi",
  UNCERTAIN: "Menunggu pemeriksaan status",
};

export const ALLOWED_LAUNDRY_TRANSITIONS: Record<
  LaundryStatus,
  readonly LaundryStatus[]
> = {
  SUBMITTED: ["PICKUP_CONFIRMED", "CANCELLED"],
  AWAITING_DROPOFF: ["RECEIVED_AT_STORE", "CANCELLED"],
  PICKUP_CONFIRMED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["RECEIVED_AT_STORE"],
  RECEIVED_AT_STORE: ["AWAITING_APPROVAL", "RETURNED_UNPROCESSED"],
  AWAITING_APPROVAL: [
    "APPROVED",
    "REVISION_REQUESTED",
    "AWAITING_APPROVAL",
    "RETURNED_UNPROCESSED",
  ],
  REVISION_REQUESTED: ["AWAITING_APPROVAL", "RETURNED_UNPROCESSED"],
  APPROVED: ["IN_PROCESS", "RETURNED_UNPROCESSED"],
  IN_PROCESS: ["READY_FOR_PICKUP", "READY_FOR_DELIVERY"],
  READY_FOR_PICKUP: ["COMPLETED"],
  READY_FOR_DELIVERY: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["COMPLETED", "READY_FOR_DELIVERY"],
  COMPLETED: [],
  CANCELLED: [],
  RETURNED_UNPROCESSED: [],
};

export function assertLaundryTransition(
  from: LaundryStatus,
  to: LaundryStatus
): void {
  const allowed = ALLOWED_LAUNDRY_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new Error(
      `Perubahan status cucian tidak diizinkan dari "${LAUNDRY_STATUS_LABELS[from]}" ke "${LAUNDRY_STATUS_LABELS[to]}".`
    );
  }
}

export function canCustomerCancelOrReschedule(status: LaundryStatus): boolean {
  return (
    status === "SUBMITTED" ||
    status === "AWAITING_DROPOFF" ||
    status === "PICKUP_CONFIRMED"
  );
}

export function canStartWashing(params: {
  laundryStatus: LaundryStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
}): { ok: boolean; reason?: string } {
  if (params.laundryStatus !== "APPROVED") {
    return {
      ok: false,
      reason: "Tagihan harus disetujui terlebih dahulu sebelum proses cuci dimulai.",
    };
  }
  if (params.paymentMethod === "DIGITAL" && params.paymentStatus !== "PAID_DIGITAL") {
    return {
      ok: false,
      reason:
        "Pesanan pembayaran digital baru dapat masuk antrean cuci setelah dana terverifikasi.",
    };
  }
  return { ok: true };
}

export function getReadyStatusForMode(mode: FulfillmentMode): LaundryStatus {
  return mode === "PICKUP_DELIVERY" ? "READY_FOR_DELIVERY" : "READY_FOR_PICKUP";
}

export function isPaymentSettled(status: PaymentStatus): boolean {
  return status === "PAID_CASH" || status === "PAID_DIGITAL";
}

export function isAttemptTerminal(status: string): boolean {
  return (
    status === "PAID" ||
    status === "DENIED" ||
    status === "CANCELLED" ||
    status === "EXPIRED" ||
    status === "FAILED"
  );
}

export function getCustomerPrimaryAction(order: {
  laundryStatus: LaundryStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  finalTotal: number | null;
}): {
  label: string;
  hint: string;
  actionType:
    | "APPROVE_QUOTE"
    | "PAY_DIGITAL"
    | "CHECK_PAYMENT"
    | "RESCHEDULE_OR_CANCEL"
    | "PRINT_OR_REORDER"
    | "NONE";
} {
  if (order.laundryStatus === "AWAITING_APPROVAL") {
    return {
      label: "Periksa & setujui tagihan",
      hint: "Cucian sudah ditimbang. Setujui nominal final atau minta koreksi.",
      actionType: "APPROVE_QUOTE",
    };
  }
  if (
    order.laundryStatus === "APPROVED" &&
    order.paymentMethod === "DIGITAL" &&
    order.paymentStatus !== "PAID_DIGITAL"
  ) {
    if (order.paymentStatus === "DIGITAL_PENDING") {
      return {
        label: "Lanjutkan / periksa pembayaran",
        hint: "Pembayaran digital sedang menunggu penyelesaian atau verifikasi.",
        actionType: "CHECK_PAYMENT",
      };
    }
    return {
      label: "Bayar tagihan digital",
      hint: "Setelah dana terverifikasi, cucian langsung masuk antrean proses.",
      actionType: "PAY_DIGITAL",
    };
  }
  if (canCustomerCancelOrReschedule(order.laundryStatus)) {
    return {
      label: "Atur jadwal atau batalkan",
      hint: "Anda masih dapat mengganti slot atau membatalkan sebelum barang diterima.",
      actionType: "RESCHEDULE_OR_CANCEL",
    };
  }
  if (order.laundryStatus === "COMPLETED") {
    return {
      label: "Cetak nota atau pesan lagi",
      hint: "Pesanan selesai dan lunas. Nota tersedia kapan saja.",
      actionType: "PRINT_OR_REORDER",
    };
  }
  return {
    label: "Pantau perkembangan",
    hint: `Status saat ini: ${LAUNDRY_STATUS_LABELS[order.laundryStatus]}.`,
    actionType: "NONE",
  };
}

export function getStatusTone(
  status: LaundryStatus | PaymentStatus | TripStatus
): "navy" | "teal" | "sky" | "beige" | "danger" {
  switch (status) {
    case "COMPLETED":
    case "PAID_CASH":
    case "PAID_DIGITAL":
    case "APPROVED":
      return "navy";
    case "IN_PROCESS":
    case "PICKED_UP":
    case "RECEIVED_AT_STORE":
    case "OUT_FOR_DELIVERY":
    case "READY_FOR_PICKUP":
    case "READY_FOR_DELIVERY":
    case "PICKUP_CONFIRMED":
    case "CONFIRMED":
    case "IN_TRANSIT":
      return "teal";
    case "AWAITING_APPROVAL":
    case "AWAITING_DIGITAL_PAYMENT":
    case "DIGITAL_PENDING":
    case "UNPAID_CASH":
    case "PENDING_APPROVAL":
    case "SCHEDULED":
      return "sky";
    case "CANCELLED":
    case "RETURNED_UNPROCESSED":
    case "FAILED_OR_EXPIRED":
    case "FAILED_ATTEMPT":
    case "REVISION_REQUESTED":
    case "REFUNDED_OR_ADJUSTED":
      return "danger";
    default:
      return "beige";
  }
}
