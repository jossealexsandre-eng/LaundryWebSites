import type { LaundryStatus, PaymentStatus, TripStatus } from "@prisma/client";
import {
  getStatusTone,
  LAUNDRY_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  TRIP_STATUS_LABELS,
} from "@/lib/domain/status";

const TONE_CLASSES = {
  navy: "bg-[var(--navy)] text-[var(--white)] border-[var(--navy)]",
  teal: "bg-[var(--teal)] text-[var(--white)] border-[var(--teal)]",
  sky: "bg-[var(--sky)] text-[var(--navy)] border-[var(--teal)]/35",
  beige: "bg-[var(--beige)] text-[var(--navy)] border-[var(--navy)]/20",
  danger: "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]",
} as const;

export function LaundryStatusBadge({ status }: { status: LaundryStatus }) {
  const tone = getStatusTone(status);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${TONE_CLASSES[tone]}`}
    >
      {LAUNDRY_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const tone = getStatusTone(status);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${TONE_CLASSES[tone]}`}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const tone = getStatusTone(status);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${TONE_CLASSES[tone]}`}
    >
      {TRIP_STATUS_LABELS[status]}
    </span>
  );
}
