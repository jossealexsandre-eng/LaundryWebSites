"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Printer,
  RefreshCw,
} from "lucide-react";
import type {
  FulfillmentMode,
  LaundryStatus,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
} from "@prisma/client";
import { ReorderButton } from "@/components/ReorderButton";
import {
  LaundryStatusBadge,
  PaymentStatusBadge,
  TripStatusBadge,
} from "@/components/StatusBadge";
import {
  canCustomerCancelOrReschedule,
  getCustomerPrimaryAction,
  isAttemptTerminal,
  PAYMENT_ATTEMPT_LABELS,
} from "@/lib/domain/status";
import {
  formatDateKeyID,
  formatDateTimeID,
  formatQty,
  formatRupiah,
} from "@/lib/format";

export interface SerializedOrderDetail {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  laundryStatus: LaundryStatus;
  paymentStatus: PaymentStatus;
  zoneId: string | null;
  zoneNameSnapshot: string | null;
  recipientNameSnapshot: string | null;
  streetAddressSnapshot: string | null;
  kelurahanSnapshot: string | null;
  kecamatanSnapshot: string | null;
  postalCodeSnapshot: string | null;
  addressNotesSnapshot: string | null;
  fragrancePreference: string;
  careNotes: string | null;
  pickupFeeSnapshot: number;
  deliveryFeeSnapshot: number;
  extraFeeAmount: number;
  extraFeeNote: string | null;
  estimatedSubtotal: number;
  estimatedTotal: number;
  finalSubtotal: number | null;
  finalTotal: number | null;
  currentQuoteVersion: number;
  approvedQuoteVersion: number | null;
  turnaroundCodeSnapshot: string | null;
  turnaroundNameSnapshot: string | null;
  turnaroundPricePerKgSnapshot: number | null;
  productionStartedAt: string | null;
  estimatedReadyAtStoreAt: string | null;
  bagCount: number;
  weighingPhotoUrl: string | null;
  estimatedCompletionAt: string | null;
  handedOverTo: string | null;
  handedOverAt: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    serviceId: string | null;
    serviceNameSnapshot: string;
    pricingUnitSnapshot: "KG" | "ITEM";
    speedTier: "REGULAR" | "EXPRESS";
    unitPriceSnapshot: number;
    minimumQtySnapshot: number;
    estimatedQty: number;
    actualQty: number | null;
    estimatedLineTotal: number;
    actualLineTotal: number | null;
    careNote: string | null;
  }>;
  quoteVersions: Array<{
    id: string;
    versionNumber: number;
    subtotalAmount: number;
    pickupFee: number;
    deliveryFee: number;
    extraFee: number;
    extraFeeNote: string | null;
    totalAmount: number;
    differenceAmount: number;
    differenceExplanation: string;
    weighingPhotoUrl: string | null;
    status: string;
    customerResponseNote: string | null;
    createdAt: string;
  }>;
  trips: Array<{
    id: string;
    tripType: "PICKUP" | "DELIVERY";
    status: TripStatus;
    scheduledDate: string | null;
    windowStart: string | null;
    windowEnd: string | null;
    courierName: string | null;
    recipientName: string | null;
    notes: string | null;
  }>;
  statusEvents: Array<{
    id: string;
    toLaundryStatus: string;
    publicMessage: string;
    actorName: string | null;
    createdAt: string;
  }>;
  paymentAttempts: Array<{
    id: string;
    merchantReference: string;
    grossAmount: number;
    status: string;
    redirectUrl: string | null;
    paymentType: string | null;
    paidAt: string | null;
    createdAt: string;
  }>;
  cashReceipt: {
    billAmount: number;
    cashTendered: number;
    changeAmount: number;
    handoverChannel: string;
    receivedByName: string;
    receivedAt: string;
  } | null;
}

interface SlotOption {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  remaining: number;
  isAvailable: boolean;
}

export function CustomerOrderDetailClient({
  order,
  timezone,
  todayKey,
  digitalConfigured,
  paymentReturned,
}: {
  order: SerializedOrderDetail;
  timezone: string;
  todayKey: string;
  digitalConfigured: boolean;
  paymentReturned: boolean;
}) {
  const router = useRouter();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Revision form
  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");

  // Reschedule / Cancel form
  const [showReschedule, setShowReschedule] = useState(false);
  const [newDate, setNewDate] = useState(todayKey);
  const [slotOptions, setSlotOptions] = useState<SlotOption[]>([]);
  const [slotLoading, setSlotLoading] = useState(false);
  const [selectedNewSlotId, setSelectedNewSlotId] = useState("");

  const activeQuote = order.quoteVersions.find(
    (q) => q.versionNumber === order.currentQuoteVersion
  );
  const latestAttempt = order.paymentAttempts[0] || null;
  const hasActiveAttempt =
    latestAttempt != null && !isAttemptTerminal(latestAttempt.status);
  const canSwitchToCash =
    order.paymentMethod === "DIGITAL" &&
    order.paymentStatus !== "PAID_DIGITAL" &&
    !hasActiveAttempt;

  const primaryAction = getCustomerPrimaryAction({
    laundryStatus: order.laundryStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    finalTotal: order.finalTotal,
  });

  const handleQuoteDecision = async (decision: "APPROVE" | "REQUEST_REVISION") => {
    if (!activeQuote) return;
    if (decision === "REQUEST_REVISION" && !revisionNote.trim()) {
      setFeedback({
        type: "error",
        text: "Tuliskan catatan alasan koreksi terlebih dahulu.",
      });
      return;
    }

    setBusyAction(decision);
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/quote/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteVersion: activeQuote.versionNumber,
          decision,
          note: decision === "REQUEST_REVISION" ? revisionNote.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal memproses persetujuan tagihan.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          decision === "APPROVE"
            ? `Tagihan v${activeQuote.versionNumber} (${formatRupiah(activeQuote.totalAmount)}) berhasil disetujui.`
            : "Permintaan koreksi telah dikirim ke gerai. Proses cuci ditahan sementara.",
      });
      setShowRevisionBox(false);
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Koneksi terputus. Coba lagi." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartOrResumeDigitalPayment = async () => {
    setBusyAction("PAY");
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/payments/checkout`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal membuka halaman pembayaran Midtrans.",
        });
        router.refresh();
        return;
      }
      if (data.attempt?.redirectUrl) {
        window.location.href = data.attempt.redirectUrl;
        return;
      }
      setFeedback({
        type: "error",
        text: "Status transaksi sedang menunggu pemeriksaan. Tekan 'Periksa status'.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Gagal terhubung ke layanan pembayaran. Coba lagi.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncPayment = async () => {
    setBusyAction("SYNC");
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/payments/sync`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal memeriksa status pembayaran.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Status pembayaran disinkronkan dari server (${PAYMENT_ATTEMPT_LABELS[data.attempt?.status] || data.orderPaymentStatus}).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Gagal menghubungi server sinkronisasi.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchToCash = async () => {
    setBusyAction("SWITCH_CASH");
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/payments/switch-cash`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Belum dapat beralih ke tunai.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "Metode pembayaran berhasil dialihkan ke Bayar di tempat (Tunai).",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Gagal mengubah metode pembayaran." });
    } finally {
      setBusyAction(null);
    }
  };

  const loadRescheduleSlots = async (dateVal: string) => {
    if (!order.zoneId) return;
    setSlotLoading(true);
    try {
      const res = await fetch(
        `/api/public/slots?zoneId=${encodeURIComponent(order.zoneId)}&date=${encodeURIComponent(dateVal)}&tripType=PICKUP`
      );
      const data = await res.json();
      setSlotOptions(data.isOpen ? data.slots || [] : []);
      setSelectedNewSlotId(data.slots?.[0]?.id || "");
    } finally {
      setSlotLoading(false);
    }
  };

  const handleReschedule = async () => {
    if (!selectedNewSlotId) return;
    setBusyAction("RESCHEDULE");
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripType: "PICKUP",
          newSlotId: selectedNewSlotId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal mengganti slot penjemputan.",
        });
        return;
      }
      setShowReschedule(false);
      setFeedback({
        type: "success",
        text: `Jadwal penjemputan diperbarui ke ${data.scheduledDate} (${data.windowStart}–${data.windowEnd}).`,
      });
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelOrder = async () => {
    setBusyAction("CANCEL");
    setFeedback(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Dibatalkan pelanggan sebelum jemput" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal membatalkan pesanan.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "Pesanan berhasil dibatalkan dan slot jadwal telah dilepas.",
      });
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  };

  const pickupTrip = order.trips.find((t) => t.tripType === "PICKUP");
  const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");

  return (
    <div className="space-y-6">
      {/* Header nomor pesanan + 2 status terpisah */}
      <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
              Detail Pesanan
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)] tabular-nums mt-0.5">
              {order.orderNumber}
            </h1>
            <p className="text-xs text-[var(--navy)] mt-1 tabular-nums">
              Dibuat {formatDateTimeID(order.createdAt, timezone)} ·{" "}
              {order.fulfillmentMode === "PICKUP_DELIVERY"
                ? "Jemput & antar kembali"
                : "Antar & ambil di gerai"}
              {order.turnaroundNameSnapshot
                ? ` · ${order.turnaroundNameSnapshot}${order.turnaroundPricePerKgSnapshot ? ` (${formatRupiah(order.turnaroundPricePerKgSnapshot)}/kg)` : ""}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LaundryStatusBadge status={order.laundryStatus} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
        </div>

        {/* Satu tindakan utama yang paling relevan (ramah ponsel) */}
        <div className="rounded-lg bg-[var(--beige)] border border-[var(--navy)]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
              Tindakan berikutnya
            </p>
            <p className="font-semibold text-sm text-[var(--navy)] mt-0.5">
              {primaryAction.hint}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href={`/akun/pesanan/${order.id}/nota`}
              className="btn-secondary text-sm min-h-[42px]"
            >
              <Printer className="w-4 h-4" />
              Nota & QR
            </Link>
            <ReorderButton order={order} compact />
          </div>
        </div>

        {paymentReturned ? (
          <div className="rounded-lg bg-[var(--sky)]/60 border border-[var(--teal)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[var(--navy)]">
            <span>
              Anda baru saja kembali dari halaman pembayaran Midtrans. Status di
              bawah bersumber dari server kami.
            </span>
            {order.paymentStatus !== "PAID_DIGITAL" && latestAttempt ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSyncPayment()}
                className="btn-primary text-xs min-h-[40px] shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                {busyAction === "SYNC" ? "Memeriksa..." : "Periksa status"}
              </button>
            ) : null}
          </div>
        ) : null}

        <div aria-live="polite">
          {feedback ? (
            <div
              className={`rounded-lg p-4 text-sm font-medium flex items-start gap-2.5 ${
                feedback.type === "success"
                  ? "bg-[var(--sky)]/60 border border-[var(--teal)] text-[var(--navy)]"
                  : "bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--teal)]" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* PANEL PERSETUJUAN TAGIHAN (Berdampingan: Estimasi vs Final) */}
      {order.laundryStatus === "AWAITING_APPROVAL" && activeQuote ? (
        <section className="rounded-xl bg-[var(--white)] border-2 border-[var(--teal)] p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
                Menunggu Persetujuan Anda · Penawaran v{activeQuote.versionNumber}
              </p>
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-[var(--navy)]">
                Hasil Penimbangan Aktual Siap Disetujui
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg bg-[var(--beige)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
                Estimasi awal saat pesan
              </p>
              <p className="font-heading text-2xl font-bold text-[var(--navy)] tabular-nums mt-1">
                {formatRupiah(order.estimatedTotal)}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--sky)] p-4 border border-[var(--teal)]">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
                Nominal final (v{activeQuote.versionNumber})
              </p>
              <p className="font-heading text-2xl font-bold text-[var(--navy)] tabular-nums mt-1">
                {formatRupiah(activeQuote.totalAmount)}
              </p>
              <p className="text-xs font-semibold text-[var(--navy)] tabular-nums mt-0.5">
                Selisih:{" "}
                {activeQuote.differenceAmount >= 0 ? "+" : ""}
                {formatRupiah(activeQuote.differenceAmount)}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--beige)]/70 border border-[var(--navy)]/12 p-4 text-sm text-[var(--navy)]">
            <p className="font-semibold mb-1">Penjelasan selisih:</p>
            <p>{activeQuote.differenceExplanation}</p>
          </div>

          {(activeQuote.weighingPhotoUrl || order.weighingPhotoUrl) ? (
            <div className="rounded-xl bg-[var(--beige)]/60 border border-[var(--navy)]/12 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--teal)]">
                Foto Bukti Timbangan dari Gerai
              </p>
              <a
                href={activeQuote.weighingPhotoUrl || order.weighingPhotoUrl || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full max-w-[320px] overflow-hidden rounded-lg border border-[var(--navy)]/15 bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeQuote.weighingPhotoUrl || order.weighingPhotoUrl || ""}
                  alt={`Foto bukti timbangan pesanan ${order.orderNumber}`}
                  className="w-full h-48 object-cover"
                />
              </a>
              <p className="text-xs text-[var(--navy)]/75">
                Ketuk gambar untuk memperbesar foto timbangan.
              </p>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleQuoteDecision("APPROVE")}
              className="btn-primary flex-1"
            >
              {busyAction === "APPROVE"
                ? "Menyetujui tagihan..."
                : `Setujui tagihan ${formatRupiah(activeQuote.totalAmount)}`}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setShowRevisionBox((v) => !v)}
              className="btn-secondary"
            >
              Minta koreksi
            </button>
          </div>

          {showRevisionBox ? (
            <div className="rounded-lg bg-[var(--beige)] p-4 space-y-3">
              <label
                htmlFor="rev-note"
                className="block text-sm font-semibold text-[var(--navy)]"
              >
                Jelaskan bagian yang perlu diperiksa ulang oleh gerai
              </label>
              <textarea
                id="rev-note"
                rows={3}
                value={revisionNote}
                onChange={(e) => setRevisionNote(e.target.value)}
                placeholder="Contoh: Mohon periksa kembali berat Cuci Lipat atau rincian biaya tambahan."
                className="w-full p-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
              />
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleQuoteDecision("REQUEST_REVISION")}
                className="btn-primary text-sm"
              >
                {busyAction === "REQUEST_REVISION"
                  ? "Mengirim permintaan koreksi..."
                  : "Kirim permintaan koreksi"}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* PANEL PEMBAYARAN DIGITAL */}
      {order.laundryStatus === "APPROVED" &&
      order.paymentMethod === "DIGITAL" &&
      order.paymentStatus !== "PAID_DIGITAL" &&
      order.finalTotal != null ? (
        <section className="rounded-xl bg-[var(--white)] border-2 border-[var(--navy)] p-5 sm:p-7 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
                Pembayaran Digital Midtrans Snap
              </p>
              <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
                Selesaikan Tagihan {formatRupiah(order.finalTotal)}
              </h2>
              <p className="text-sm text-[var(--navy)] mt-1">
                Cucian segera masuk antrean pencucian begitu dana terverifikasi.
              </p>
            </div>
            <CreditCard className="w-6 h-6 text-[var(--teal)] shrink-0" />
          </div>

          {!digitalConfigured ? (
            <div className="rounded-lg bg-[var(--beige)] border border-[var(--navy)]/20 p-4 space-y-3 text-sm text-[var(--navy)]">
              <p className="font-semibold">
                Pembayaran digital belum diaktifkan toko.
              </p>
              <p>
                Anda dapat mengalihkan pesanan ini ke metode{" "}
                <strong>Bayar di tempat (Tunai)</strong> agar cucian bisa segera
                diproses.
              </p>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSwitchToCash()}
                className="btn-primary text-sm"
              >
                {busyAction === "SWITCH_CASH"
                  ? "Mengalihkan..."
                  : "Alihkan ke bayar tunai"}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {latestAttempt ? (
                <div className="rounded-lg bg-[var(--beige)] p-3.5 text-xs text-[var(--navy)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      Referensi: {latestAttempt.merchantReference}
                    </p>
                    <p>
                      Status terakhir:{" "}
                      <strong>
                        {PAYMENT_ATTEMPT_LABELS[latestAttempt.status] ||
                          latestAttempt.status}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSyncPayment()}
                    className="btn-secondary text-xs min-h-[38px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {busyAction === "SYNC" ? "Memeriksa..." : "Periksa status"}
                  </button>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleStartOrResumeDigitalPayment()}
                  className="btn-primary flex-1"
                >
                  <ExternalLink className="w-4 h-4" />
                  {busyAction === "PAY"
                    ? "Menyiapkan halaman pembayaran..."
                    : hasActiveAttempt && latestAttempt?.redirectUrl
                      ? `Lanjutkan pembayaran ${formatRupiah(order.finalTotal)}`
                      : `Bayar ${formatRupiah(order.finalTotal)}`}
                </button>

                {canSwitchToCash ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSwitchToCash()}
                    className="btn-secondary text-sm"
                  >
                    Alihkan ke tunai
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* RINCIAN ITEM & BIAYA */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
            Rincian Layanan & Biaya
          </h2>
          {order.weighingPhotoUrl && order.laundryStatus !== "AWAITING_APPROVAL" ? (
            <a
              href={order.weighingPhotoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[var(--teal)] hover:underline"
            >
              Lihat foto bukti timbangan
            </a>
          ) : null}
        </div>

        <div className="divide-y divide-[var(--sky)]/70 text-sm">
          {order.items.map((item) => (
            <div
              key={item.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="font-semibold text-[var(--navy)]">
                  {item.serviceNameSnapshot}{" "}
                  {item.speedTier === "EXPRESS" ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--sky)] text-[var(--navy)]">
                      Ekspres
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-[var(--navy)] tabular-nums mt-0.5">
                  Tarif terkunci {formatRupiah(item.unitPriceSnapshot)}/
                  {item.pricingUnitSnapshot === "KG" ? "kg" : "potong"} (min.{" "}
                  {formatQty(item.minimumQtySnapshot, item.pricingUnitSnapshot)})
                  · Estimasi{" "}
                  {formatQty(item.estimatedQty, item.pricingUnitSnapshot)}
                  {item.actualQty != null
                    ? ` → Aktual ${formatQty(item.actualQty, item.pricingUnitSnapshot)}`
                    : ""}
                </p>
              </div>
              <div className="sm:text-right tabular-nums">
                <p className="font-semibold text-[var(--navy)]">
                  {formatRupiah(
                    item.actualLineTotal ?? item.estimatedLineTotal
                  )}
                </p>
                {item.actualLineTotal != null &&
                item.actualLineTotal !== item.estimatedLineTotal ? (
                  <p className="text-xs text-[var(--navy)] line-through">
                    {formatRupiah(item.estimatedLineTotal)}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[var(--sky)] space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span>Subtotal layanan</span>
            <span className="tabular-nums font-semibold">
              {formatRupiah(order.finalSubtotal ?? order.estimatedSubtotal)}
            </span>
          </div>
          {order.fulfillmentMode === "PICKUP_DELIVERY" ? (
            <>
              <div className="flex justify-between">
                <span>Ongkos jemput</span>
                <span className="tabular-nums">
                  {formatRupiah(order.pickupFeeSnapshot)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ongkos antar</span>
                <span className="tabular-nums">
                  {formatRupiah(order.deliveryFeeSnapshot)}
                </span>
              </div>
            </>
          ) : null}
          {order.extraFeeAmount > 0 ? (
            <div className="flex justify-between">
              <span>
                Biaya tambahan{" "}
                {order.extraFeeNote ? `(${order.extraFeeNote})` : ""}
              </span>
              <span className="tabular-nums">
                {formatRupiah(order.extraFeeAmount)}
              </span>
            </div>
          ) : null}
          <div className="pt-2 border-t border-[var(--navy)]/20 flex justify-between items-baseline">
            <span className="font-heading font-bold text-base">
              {order.finalTotal != null ? "Total Tagihan Final" : "Perkiraan Total"}
            </span>
            <span className="font-heading font-bold text-xl tabular-nums">
              {formatRupiah(order.finalTotal ?? order.estimatedTotal)}
            </span>
          </div>
        </div>

        {order.cashReceipt ? (
          <div className="rounded-lg bg-[var(--beige)] p-3.5 text-xs text-[var(--navy)] space-y-1 tabular-nums">
            <p className="font-semibold">Bukti Pelunasan Tunai</p>
            <p>
              Tagihan {formatRupiah(order.cashReceipt.billAmount)} · Dibayar{" "}
              {formatRupiah(order.cashReceipt.cashTendered)} · Kembalian{" "}
              {formatRupiah(order.cashReceipt.changeAmount)}
            </p>
            <p>
              Diterima oleh {order.cashReceipt.receivedByName} pada{" "}
              {formatDateTimeID(order.cashReceipt.receivedAt, timezone)}
            </p>
          </div>
        ) : null}
      </section>

      {/* PERJALANAN JEMPUT / ANTAR + UBAH JADWAL / BATALKAN */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
        <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
          Perjalanan & Perawatan
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg bg-[var(--beige)]/60 p-4 space-y-1.5">
            <p className="font-semibold text-[var(--navy)]">
              Waktu Pengerjaan & Siap di Gerai
            </p>
            {order.turnaroundNameSnapshot ? (
              <p>
                <strong>Paket:</strong> {order.turnaroundNameSnapshot}
                {order.turnaroundPricePerKgSnapshot
                  ? ` (${formatRupiah(order.turnaroundPricePerKgSnapshot)}/kg)`
                  : ""}
              </p>
            ) : null}
            <p className="tabular-nums">
              <strong>Perkiraan siap di gerai:</strong>{" "}
              {formatDateTimeID(
                order.estimatedReadyAtStoreAt ?? order.estimatedCompletionAt,
                timezone
              )}
            </p>
            <p className="text-xs text-[var(--teal)]">
              {order.productionStartedAt
                ? `Dihitung dari waktu mulai proses aktual (${formatDateTimeID(order.productionStartedAt, timezone)})`
                : "Perkiraan awal berdasarkan slot produksi gerai; diperbarui saat proses dimulai."}
            </p>
            <p className="pt-1 border-t border-[var(--navy)]/10">
              <strong>Pewangi:</strong> {order.fragrancePreference}
            </p>
            <p>
              <strong>Catatan:</strong> {order.careNotes || "Tidak ada catatan khusus"}
            </p>
          </div>

          <div className="rounded-lg bg-[var(--sky)]/35 p-4 space-y-2.5">
            <p className="font-semibold text-[var(--navy)]">
              Jadwal Tiba di Rumah & Kurir
              {order.zoneNameSnapshot ? ` (${order.zoneNameSnapshot})` : ""}
            </p>
            {order.fulfillmentMode === "PICKUP_DELIVERY" ? (
              <>
                {pickupTrip ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Penjemputan</span>
                      <TripStatusBadge status={pickupTrip.status} />
                    </div>
                    <p className="text-xs tabular-nums">
                      {pickupTrip.scheduledDate
                        ? `${formatDateKeyID(pickupTrip.scheduledDate)} · ${pickupTrip.windowStart}–${pickupTrip.windowEnd}`
                        : "Belum dijadwalkan"}
                    </p>
                  </div>
                ) : null}
                {deliveryTrip ? (
                  <div className="space-y-1 pt-2 border-t border-[var(--navy)]/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        Jadwal tiba di rumah (antar kurir)
                      </span>
                      <TripStatusBadge status={deliveryTrip.status} />
                    </div>
                    <p className="text-xs tabular-nums">
                      {deliveryTrip.scheduledDate
                        ? `${formatDateKeyID(deliveryTrip.scheduledDate)} · ${deliveryTrip.windowStart}–${deliveryTrip.windowEnd}`
                        : "Slot kurir dijadwalkan gerai setelah cucian siap"}
                    </p>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-[var(--navy)]">
                Mode gerai: cucian dapat diambil langsung di gerai sesuai
                perkiraan waktu siap di gerai.
              </p>
            )}
          </div>
        </div>

        {/* Ganti slot / batalkan sebelum dijemput atau diterima */}
        {canCustomerCancelOrReschedule(order.laundryStatus) ? (
          <div className="pt-3 border-t border-[var(--sky)] space-y-4">
            <div className="flex flex-wrap gap-2.5">
              {order.fulfillmentMode === "PICKUP_DELIVERY" && order.zoneId ? (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showReschedule;
                    setShowReschedule(nextOpen);
                    if (nextOpen) void loadRescheduleSlots(newDate);
                  }}
                  className="btn-secondary text-sm"
                >
                  <CalendarClock className="w-4 h-4" />
                  Ganti slot penjemputan
                </button>
              ) : null}
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCancelOrder()}
                className="min-h-[44px] px-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-sm font-semibold hover:bg-[#FEE2E2] cursor-pointer"
              >
                {busyAction === "CANCEL"
                  ? "Membatalkan..."
                  : "Batalkan pesanan"}
              </button>
            </div>

            {showReschedule ? (
              <div className="rounded-lg bg-[var(--beige)] p-4 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label
                      htmlFor="resched-date"
                      className="block text-xs font-semibold text-[var(--navy)] mb-1"
                    >
                      Pilih tanggal baru
                    </label>
                    <input
                      id="resched-date"
                      type="date"
                      min={todayKey}
                      value={newDate}
                      onChange={(e) => {
                        setNewDate(e.target.value);
                        void loadRescheduleSlots(e.target.value);
                      }}
                      className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm tabular-nums"
                    />
                  </div>
                </div>

                {slotLoading ? (
                  <p className="text-xs text-[var(--navy)]">Memuat slot...</p>
                ) : slotOptions.length === 0 ? (
                  <p className="text-xs text-[#991B1B]">
                    Tidak ada slot tersedia pada tanggal ini.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {slotOptions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedNewSlotId(s.id)}
                        className={`min-h-[42px] px-3.5 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer ${
                          selectedNewSlotId === s.id
                            ? "bg-[var(--sky)] border-[var(--teal)] text-[var(--navy)]"
                            : "bg-[var(--white)] border-[var(--navy)]/20 text-[var(--navy)]"
                        }`}
                      >
                        {s.startTime}–{s.endTime} (sisa {s.remaining})
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!selectedNewSlotId || busyAction !== null}
                  onClick={() => void handleReschedule()}
                  className="btn-primary text-sm"
                >
                  {busyAction === "RESCHEDULE"
                    ? "Menyimpan jadwal baru..."
                    : "Simpan slot baru"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* TIMELINE PERKEMBANGAN */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
        <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
          Timeline Pesanan
        </h2>
        <ol className="space-y-4 border-l-2 border-[var(--sky)] pl-5">
          {order.statusEvents.map((ev, idx) => (
            <li key={ev.id} className="relative">
              <span
                className={`absolute -left-[27px] top-1 w-3 h-3 rounded-full border-2 border-white ${
                  idx === 0 ? "bg-[var(--teal)]" : "bg-[var(--sky)]"
                }`}
              />
              <p className="text-sm font-medium text-[var(--navy)]">
                {ev.publicMessage}
              </p>
              <p className="text-xs text-[var(--navy)] tabular-nums mt-0.5">
                {formatDateTimeID(ev.createdAt, timezone)}
                {ev.actorName ? ` · ${ev.actorName}` : ""}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
