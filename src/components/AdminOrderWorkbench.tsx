"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Printer,
  RefreshCw,
  Scale,
  Tag,
  Truck,
  X,
} from "lucide-react";
import type {
  FulfillmentMode,
  LaundryStatus,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
} from "@prisma/client";
import {
  LaundryStatusBadge,
  PaymentStatusBadge,
  TripStatusBadge,
} from "@/components/StatusBadge";
import { PAYMENT_ATTEMPT_LABELS } from "@/lib/domain/status";
import { formatDateTimeID, formatQty, formatRupiah } from "@/lib/format";
import { buildOrderWhatsAppHref } from "@/lib/whatsapp";

export interface AdminOrderFull {
  id: string;
  orderNumber: string;
  version: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  sourceChannel: string;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  laundryStatus: LaundryStatus;
  paymentStatus: PaymentStatus;
  zoneId: string | null;
  zoneNameSnapshot: string | null;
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
    serviceNameSnapshot: string;
    pricingUnitSnapshot: "KG" | "ITEM";
    speedTier: string;
    unitPriceSnapshot: number;
    minimumQtySnapshot: number;
    estimatedQty: number;
    actualQty: number | null;
    estimatedLineTotal: number;
    actualLineTotal: number | null;
  }>;
  quoteVersions: Array<{
    id: string;
    versionNumber: number;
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
    attempts: Array<{
      id: string;
      attemptNumber: number;
      outcome: string;
      courierName: string | null;
      note: string | null;
      attemptedAt: string;
    }>;
  }>;
  statusEvents: Array<{
    id: string;
    toLaundryStatus: string;
    publicMessage: string;
    internalNote: string | null;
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
    fraudStatus: string | null;
    paidAt: string | null;
    createdAt: string;
    providerEvents: Array<{
      id: string;
      source: string;
      providerStatus: string;
      processingOutcome: string;
      receivedAt: string;
    }>;
  }>;
  cashReceipt: {
    billAmount: number;
    cashTendered: number;
    changeAmount: number;
    handoverChannel: string;
    receivedByName: string;
    receivedAt: string;
    note: string | null;
  } | null;
  paymentCorrections: Array<{
    id: string;
    correctionType: string;
    amount: number;
    reason: string;
    recordedByName: string;
    effectiveAt: string;
  }>;
}

interface SlotOption {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  remaining: number;
}

export function AdminOrderWorkbench({
  order,
  storeName,
  trackingToken,
  timezone,
  todayKey,
  digitalConfigured,
}: {
  order: AdminOrderFull;
  storeName: string;
  trackingToken: string | null;
  timezone: string;
  todayKey: string;
  digitalConfigured: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  // Weighing form state
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      order.items.map((i) => [
        i.id,
        String(i.actualQty ?? i.estimatedQty),
      ])
    )
  );
  const [extraFee, setExtraFee] = useState(String(order.extraFeeAmount || 0));
  const [extraFeeNote, setExtraFeeNote] = useState(order.extraFeeNote || "");
  const [bagCount, setBagCount] = useState(String(order.bagCount || 1));
  const [weighNote, setWeighNote] = useState("");
  const [weighingPhotoUrl, setWeighingPhotoUrl] = useState<string | null>(
    order.weighingPhotoUrl
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [approveInStoreNow, setApproveInStoreNow] = useState(false);

  // Courier / Handover state
  const [courierName, setCourierName] = useState(
    order.trips.find((t) => t.courierName)?.courierName || ""
  );
  const [handedOverTo, setHandedOverTo] = useState(order.customerName);

  // Delivery slot picker
  const [deliveryDate, setDeliveryDate] = useState(todayKey);
  const [deliverySlots, setDeliverySlots] = useState<SlotOption[]>([]);
  const [selectedDeliverySlotId, setSelectedDeliverySlotId] = useState("");
  const [failedReason, setFailedReason] = useState("");

  // Cash receipt form
  const [cashTendered, setCashTendered] = useState(
    String(order.finalTotal ?? order.estimatedTotal)
  );
  const [cashChannel, setCashChannel] = useState<
    "STORE_COUNTER" | "COURIER_DELIVERY"
  >(
    order.fulfillmentMode === "PICKUP_DELIVERY"
      ? "COURIER_DELIVERY"
      : "STORE_COUNTER"
  );
  const [completeWithCash, setCompleteWithCash] = useState(true);
  const [cashNote, setCashNote] = useState("");

  // Return unprocessed
  const [returnReason, setReturnReason] = useState("");

  // Payment correction
  const [corrType, setCorrType] = useState<
    "REFUND" | "REVERSAL" | "DISCREPANCY" | "MANUAL_ADJUSTMENT"
  >("REFUND");
  const [corrAmount, setCorrAmount] = useState("");
  const [corrReason, setCorrReason] = useState("");

  const runApi = async (
    key: string,
    url: string,
    payload: unknown,
    successText: string
  ) => {
    setBusy(key);
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Operasi gagal dijalankan.",
        });
        return null;
      }
      setFeedback({ type: "success", text: successText });
      router.refresh();
      return data;
    } catch {
      setFeedback({ type: "error", text: "Gagal terhubung ke server." });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const fetchDeliverySlots = async (dateVal: string) => {
    if (!order.zoneId) return;
    const res = await fetch(
      `/api/public/slots?zoneId=${encodeURIComponent(order.zoneId)}&date=${encodeURIComponent(dateVal)}&tripType=DELIVERY`
    );
    const data = await res.json();
    const list = (data.isOpen ? data.slots || [] : []) as SlotOption[];
    setDeliverySlots(list);
    setSelectedDeliverySlotId(list[0]?.id || "");
  };

  const handleUploadWeighingPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/uploads", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal mengunggah foto timbangan.",
        });
        return;
      }
      setWeighingPhotoUrl(data.publicUrl as string);
      setFeedback({
        type: "success",
        text: "Foto bukti timbangan siap dilampirkan saat hasil timbang disimpan.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Koneksi terputus saat mengunggah foto.",
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleWeighSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = order.items.map((i) => ({
      orderItemId: i.id,
      actualQty: Number((qtyInputs[i.id] || "0").replace(",", ".")),
    }));
    await runApi(
      "WEIGH",
      `/api/admin/orders/${order.id}/weigh`,
      {
        expectedVersion: order.version,
        items,
        extraFeeAmount: Math.max(0, Math.round(Number(extraFee || "0"))),
        extraFeeNote: extraFeeNote.trim() || null,
        bagCount: Math.max(1, Math.round(Number(bagCount || "1"))),
        reasonNote: weighNote.trim() || null,
        weighingPhotoUrl: weighingPhotoUrl || "",
        approveInStoreNow,
      },
      approveInStoreNow
        ? "Hasil timbang dicatat dan disetujui langsung di gerai."
        : "Hasil timbang disimpan dan tagihan dikirim ke pelanggan untuk disetujui."
    );
  };

  const handleCashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tendered = Math.round(Number(cashTendered || "0"));
    await runApi(
      "CASH",
      `/api/admin/orders/${order.id}/cash`,
      {
        cashTendered: tendered,
        handoverChannel: cashChannel,
        handedOverTo: handedOverTo.trim() || order.customerName,
        completeOrderNow: completeWithCash,
        note: cashNote.trim() || null,
      },
      "Penerimaan tunai berhasil dicatat ke buku kas."
    );
  };

  const canWeigh =
    order.laundryStatus === "RECEIVED_AT_STORE" ||
    order.laundryStatus === "AWAITING_APPROVAL" ||
    order.laundryStatus === "REVISION_REQUESTED";

  const canReceiveCash =
    order.paymentMethod === "CASH" &&
    order.paymentStatus === "UNPAID_CASH" &&
    order.finalTotal != null &&
    !order.cashReceipt;

  const billNow = order.finalTotal ?? order.estimatedTotal;
  const computedChange = Math.max(
    0,
    Math.round(Number(cashTendered || "0")) - billNow
  );

  const pickupTrip = order.trips.find((t) => t.tripType === "PICKUP");
  const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");

  const itemsSummary = order.items
    .map(
      (i) =>
        `${i.serviceNameSnapshot} ${formatQty(i.actualQty ?? i.estimatedQty, i.pricingUnitSnapshot)}`
    )
    .join(", ");

  const waMessageKind =
    order.laundryStatus === "AWAITING_APPROVAL"
      ? "WEIGH_QUOTE"
      : order.laundryStatus === "READY_FOR_PICKUP" ||
          order.laundryStatus === "READY_FOR_DELIVERY"
        ? "READY"
        : "STATUS";

  const waActionLabel =
    waMessageKind === "WEIGH_QUOTE"
      ? "Kirim tagihan timbang via WA"
      : waMessageKind === "READY"
        ? "Kabari cucian siap via WA"
        : "Kirim info status via WA";

  const waHref = buildOrderWhatsAppHref(order.customerPhone, waMessageKind, {
    storeName,
    orderNumber: order.orderNumber,
    orderId: order.id,
    customerName: order.customerName,
    laundryStatus: order.laundryStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    fulfillmentMode: order.fulfillmentMode,
    turnaroundName: order.turnaroundNameSnapshot,
    finalTotal: order.finalTotal,
    estimatedTotal: order.estimatedTotal,
    estimatedReadyAt: order.estimatedReadyAtStoreAt ?? order.estimatedCompletionAt,
    timezone,
    origin,
    trackingToken,
    itemsSummary,
  });

  return (
    <div className="space-y-6">
      {/* Header pesanan + cetak nota & label */}
      <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-bold text-[var(--navy)] tabular-nums">
                {order.orderNumber}
              </h1>
              <LaundryStatusBadge status={order.laundryStatus} />
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <p className="text-sm text-[var(--navy)] mt-1">
              <strong>{order.customerName}</strong> ·{" "}
              <span className="tabular-nums">{order.customerPhone}</span> ·{" "}
              {order.fulfillmentMode === "PICKUP_DELIVERY"
                ? `Antar jemput (${order.zoneNameSnapshot})`
                : "Jalur gerai"}{" "}
              · {order.paymentMethod === "DIGITAL" ? "Digital" : "Tunai"}
              {order.turnaroundNameSnapshot
                ? ` · ${order.turnaroundNameSnapshot}${order.turnaroundPricePerKgSnapshot ? ` (${formatRupiah(order.turnaroundPricePerKgSnapshot)}/kg)` : ""}`
                : ""}
            </p>
            {order.streetAddressSnapshot ? (
              <p className="text-xs text-[var(--navy)] mt-1">
                Alamat: {order.streetAddressSnapshot}
                {order.kelurahanSnapshot ? `, ${order.kelurahanSnapshot}` : ""}
                {order.postalCodeSnapshot ? ` ${order.postalCodeSnapshot}` : ""}
                {order.addressNotesSnapshot
                  ? ` (${order.addressNotesSnapshot})`
                  : ""}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {waActionLabel}
              </a>
            ) : null}
            <Link
              href={`/akun/pesanan/${order.id}/nota`}
              className="btn-secondary text-xs min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              Cetak nota
            </Link>
            <Link
              href={`/admin/pesanan/${order.id}/label`}
              className="btn-secondary text-xs min-h-[40px]"
            >
              <Tag className="w-4 h-4" />
              Cetak label ({order.bagCount} kantong)
            </Link>
          </div>
        </div>

        <div aria-live="polite">
          {feedback ? (
            <div
              className={`rounded-lg p-3.5 text-sm font-medium flex items-start gap-2 ${
                feedback.type === "success"
                  ? "bg-[var(--sky)]/65 border border-[var(--teal)] text-[var(--navy)]"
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KOLOM KIRI: AKSI OPERASIONAL & TIMBANG */}
        <div className="lg:col-span-7 space-y-6">
          {/* AKSI TAHAP BERIKUTNYA */}
          <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
            <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
              Aksi Tahap Operasional
            </h2>

            {/* Tahap sebelum diterima gerai */}
            {order.laundryStatus === "SUBMITTED" ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="Nama petugas kurir penjemput (opsional)"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                />
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "STAGE",
                      `/api/admin/orders/${order.id}/stage`,
                      {
                        targetStatus: "PICKUP_CONFIRMED",
                        expectedVersion: order.version,
                        courierName,
                      },
                      "Penjemputan dikonfirmasi."
                    )
                  }
                  className="btn-primary w-full sm:w-auto"
                >
                  Konfirmasi penjemputan
                </button>
              </div>
            ) : null}

            {order.laundryStatus === "PICKUP_CONFIRMED" ? (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "STAGE",
                      `/api/admin/orders/${order.id}/stage`,
                      {
                        targetStatus: "PICKED_UP",
                        expectedVersion: order.version,
                        courierName,
                      },
                      "Status diperbarui: barang sudah dijemput kurir."
                    )
                  }
                  className="btn-primary"
                >
                  Catat barang dijemput kurir
                </button>
              </div>
            ) : null}

            {order.laundryStatus === "PICKED_UP" ||
            order.laundryStatus === "AWAITING_DROPOFF" ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void runApi(
                    "STAGE",
                    `/api/admin/orders/${order.id}/stage`,
                    {
                      targetStatus: "RECEIVED_AT_STORE",
                      expectedVersion: order.version,
                    },
                    "Barang dicatat diterima di gerai. Silakan lanjutkan penimbangan."
                  )
                }
                className="btn-primary"
              >
                Catat diterima di gerai
              </button>
            ) : null}

            {/* Persetujuan langsung di gerai saat AWAITING_APPROVAL */}
            {order.laundryStatus === "AWAITING_APPROVAL" ? (
              <div className="rounded-lg bg-[var(--sky)]/45 border border-[var(--teal)]/40 p-4 space-y-2.5 text-sm">
                <p className="font-semibold text-[var(--navy)]">
                  Menunggu persetujuan pelanggan untuk tagihan v
                  {order.currentQuoteVersion} (
                  {formatRupiah(order.finalTotal ?? 0)}).
                </p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "INSTORE_APPROVE",
                      `/api/orders/${order.id}/quote/respond`,
                      {
                        quoteVersion: order.currentQuoteVersion,
                        decision: "APPROVE",
                        inStoreApproval: true,
                      },
                      "Persetujuan langsung pelanggan di gerai telah dicatat."
                    )
                  }
                  className="btn-secondary text-xs"
                >
                  Catat persetujuan langsung pelanggan di gerai
                </button>
              </div>
            ) : null}

            {/* Mulai proses cuci */}
            {order.laundryStatus === "APPROVED" ? (
              <div className="space-y-3">
                {order.paymentMethod === "DIGITAL" &&
                order.paymentStatus !== "PAID_DIGITAL" ? (
                  <p className="text-sm text-[var(--navy)] bg-[var(--beige)] rounded-lg p-3.5">
                    Pesanan digital baru dapat mulai dicuci setelah pembayaran
                    terverifikasi. Gunakan panel pembayaran digital di kanan
                    untuk menampilkan tautan atau memeriksa status.
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "START_WASH",
                      `/api/admin/orders/${order.id}/stage`,
                      {
                        targetStatus: "IN_PROCESS",
                        expectedVersion: order.version,
                      },
                      "Pesanan masuk proses pencucian."
                    )
                  }
                  className="btn-primary"
                >
                  Mulai proses cuci
                </button>
              </div>
            ) : null}

            {/* Selesai cuci -> Siap diambil / Siap diantar */}
            {order.laundryStatus === "IN_PROCESS" ? (
              <div className="space-y-4">
                {order.fulfillmentMode === "PICKUP_DELIVERY" && order.zoneId ? (
                  <div className="rounded-lg bg-[var(--beige)] p-4 space-y-3">
                    <p className="text-sm font-semibold text-[var(--navy)]">
                      Jadwalkan slot pengantaran (opsional langsung saat siap)
                    </p>
                    <div className="flex flex-wrap gap-2 items-end">
                      <input
                        type="date"
                        min={todayKey}
                        value={deliveryDate}
                        onChange={(e) => {
                          setDeliveryDate(e.target.value);
                          void fetchDeliverySlots(e.target.value);
                        }}
                        className="min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void fetchDeliverySlots(deliveryDate)}
                        className="btn-secondary text-xs min-h-[40px]"
                      >
                        Muat slot antar
                      </button>
                    </div>
                    {deliverySlots.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {deliverySlots.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSelectedDeliverySlotId(s.id)}
                            className={`px-3 py-2 rounded-lg text-xs font-semibold border tabular-nums cursor-pointer ${
                              selectedDeliverySlotId === s.id
                                ? "bg-[var(--sky)] border-[var(--teal)]"
                                : "bg-white border-[var(--navy)]/20"
                            }`}
                          >
                            {s.startTime}–{s.endTime} (sisa {s.remaining})
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "READY",
                      `/api/admin/orders/${order.id}/stage`,
                      {
                        targetStatus:
                          order.fulfillmentMode === "PICKUP_DELIVERY"
                            ? "READY_FOR_DELIVERY"
                            : "READY_FOR_PICKUP",
                        expectedVersion: order.version,
                        deliverySlotId: selectedDeliverySlotId || null,
                        courierName: courierName || null,
                      },
                      "Pesanan ditandai siap diserahkan."
                    )
                  }
                  className="btn-primary"
                >
                  {order.fulfillmentMode === "PICKUP_DELIVERY"
                    ? "Tandai siap diantar"
                    : "Tandai siap diambil di gerai"}
                </button>
              </div>
            ) : null}

            {/* Siap diantar -> jadwalkan slot & berangkatkan */}
            {order.laundryStatus === "READY_FOR_DELIVERY" ? (
              <div className="space-y-4">
                {order.zoneId ? (
                  <div className="rounded-lg bg-[var(--beige)] p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase text-[var(--navy)]">
                      Atur / ubah jadwal slot pengantaran
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="date"
                        min={todayKey}
                        value={deliveryDate}
                        onChange={(e) => {
                          setDeliveryDate(e.target.value);
                          void fetchDeliverySlots(e.target.value);
                        }}
                        className="min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void fetchDeliverySlots(deliveryDate)}
                        className="btn-secondary text-xs min-h-[40px]"
                      >
                        Cek slot antar
                      </button>
                    </div>
                    {deliverySlots.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {deliverySlots.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedDeliverySlotId(s.id)}
                              className={`px-3 py-2 rounded-lg text-xs font-semibold border tabular-nums cursor-pointer ${
                                selectedDeliverySlotId === s.id
                                  ? "bg-[var(--sky)] border-[var(--teal)]"
                                  : "bg-white border-[var(--navy)]/20"
                              }`}
                            >
                              {s.startTime}–{s.endTime} (sisa {s.remaining})
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={!selectedDeliverySlotId || busy !== null}
                          onClick={() =>
                            void runApi(
                              "SET_DELIV_SLOT",
                              `/api/orders/${order.id}/reschedule`,
                              {
                                tripType: "DELIVERY",
                                newSlotId: selectedDeliverySlotId,
                                courierName,
                              },
                              "Slot pengantaran berhasil dijadwalkan."
                            )
                          }
                          className="btn-secondary text-xs"
                        >
                          Simpan slot pengantaran
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-3 items-center">
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="Nama kurir pengantar"
                    className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      void runApi(
                        "OUT_DELIV",
                        `/api/admin/orders/${order.id}/stage`,
                        {
                          targetStatus: "OUT_FOR_DELIVERY",
                          expectedVersion: order.version,
                          courierName,
                        },
                        "Pesanan dicatat dalam perjalanan pengantaran."
                      )
                    }
                    className="btn-primary"
                  >
                    <Truck className="w-4 h-4" />
                    Berangkatkan pengantaran
                  </button>
                </div>
              </div>
            ) : null}

            {/* Serah terima selesai (jika sudah lunas) + Gagal antar */}
            {(order.laundryStatus === "READY_FOR_PICKUP" ||
              order.laundryStatus === "OUT_FOR_DELIVERY") && (
              <div className="space-y-4 pt-2 border-t border-[var(--sky)]">
                <div className="space-y-2.5">
                  <label
                    htmlFor="handover-to"
                    className="block text-xs font-semibold text-[var(--navy)]"
                  >
                    Nama penerima serah terima
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="handover-to"
                      type="text"
                      value={handedOverTo}
                      onChange={(e) => setHandedOverTo(e.target.value)}
                      placeholder="Nama penerima"
                      className="flex-1 min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                    />
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void runApi(
                          "COMPLETE",
                          `/api/admin/orders/${order.id}/stage`,
                          {
                            targetStatus: "COMPLETED",
                            expectedVersion: order.version,
                            handedOverTo,
                            courierName,
                          },
                          "Serah terima dicatat dan pesanan ditutup Selesai."
                        )
                      }
                      className="btn-primary"
                    >
                      Catat serah terima & selesai
                    </button>
                  </div>
                </div>

                {order.laundryStatus === "OUT_FOR_DELIVERY" ? (
                  <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#991B1B]">
                      Penerima tidak ditemukan? Catat gagal antar
                    </p>
                    <input
                      type="text"
                      value={failedReason}
                      onChange={(e) => setFailedReason(e.target.value)}
                      placeholder="Contoh: Rumah kosong, telepon tidak diangkat"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#FECACA] bg-white text-sm"
                    />
                    <button
                      type="button"
                      disabled={!failedReason.trim() || busy !== null}
                      onClick={() =>
                        void runApi(
                          "FAILED_DELIV",
                          `/api/admin/orders/${order.id}/delivery-attempt`,
                          {
                            reason: failedReason,
                            courierName,
                          },
                          "Percobaan gagal antar dicatat. Silakan jadwalkan ulang slot pengantaran."
                        )
                      }
                      className="min-h-[40px] px-4 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Catat gagal antar (kembali ke Siap diantar)
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {order.laundryStatus === "COMPLETED" ? (
              <p className="text-sm font-medium text-[var(--navy)]">
                Pesanan telah selesai diserahkan kepada{" "}
                <strong>{order.handedOverTo}</strong> pada{" "}
                <span className="tabular-nums">
                  {formatDateTimeID(order.handedOverAt, timezone)}
                </span>
                .
              </p>
            ) : null}
          </section>

          {/* FORM PENIMBANGAN AKTUAL & REVISI TAGIHAN */}
          {canWeigh ? (
            <form
              onSubmit={handleWeighSubmit}
              className="rounded-xl bg-[var(--white)] border-2 border-[var(--teal)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[var(--teal)]" />
                <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
                  Catat Hasil Timbang & Kirim Tagihan (v
                  {order.currentQuoteVersion + 1})
                </h2>
              </div>

              <div className="space-y-3">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg bg-[var(--beige)]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[var(--navy)]">
                        {item.serviceNameSnapshot}
                      </p>
                      <p className="text-xs text-[var(--navy)] tabular-nums">
                        Tarif terkunci {formatRupiah(item.unitPriceSnapshot)}/
                        {item.pricingUnitSnapshot === "KG" ? "kg" : "potong"} ·
                        Estimasi{" "}
                        {formatQty(item.estimatedQty, item.pricingUnitSnapshot)}{" "}
                        · Min.{" "}
                        {formatQty(
                          item.minimumQtySnapshot,
                          item.pricingUnitSnapshot
                        )}
                      </p>
                    </div>
                    <div className="w-full sm:w-36">
                      <label
                        htmlFor={`weigh-${item.id}`}
                        className="block text-[11px] font-semibold text-[var(--navy)] mb-0.5"
                      >
                        Aktual ({item.pricingUnitSnapshot === "KG" ? "kg" : "ptg"})
                      </label>
                      <input
                        id={`weigh-${item.id}`}
                        type="number"
                        step={item.pricingUnitSnapshot === "KG" ? "0.01" : "1"}
                        min="0.01"
                        required
                        value={qtyInputs[item.id] ?? ""}
                        onChange={(e) =>
                          setQtyInputs((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm font-semibold tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="weigh-bags"
                    className="block text-xs font-semibold text-[var(--navy)] mb-1"
                  >
                    Jumlah kantong
                  </label>
                  <input
                    id="weigh-bags"
                    type="number"
                    min="1"
                    max="50"
                    value={bagCount}
                    onChange={(e) => setBagCount(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="weigh-extra"
                    className="block text-xs font-semibold text-[var(--navy)] mb-1"
                  >
                    Biaya tambahan (Rp)
                  </label>
                  <input
                    id="weigh-extra"
                    type="number"
                    min="0"
                    step="500"
                    value={extraFee}
                    onChange={(e) => setExtraFee(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="weigh-extra-note"
                    className="block text-xs font-semibold text-[var(--navy)] mb-1"
                  >
                    Keterangan biaya tambahan
                  </label>
                  <input
                    id="weigh-extra-note"
                    type="text"
                    value={extraFeeNote}
                    onChange={(e) => setExtraFeeNote(e.target.value)}
                    placeholder="Mis. noda tinta berat"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="weigh-note"
                  className="block text-xs font-semibold text-[var(--navy)] mb-1"
                >
                  Catatan tambahan penimbangan (opsional)
                </label>
                <input
                  id="weigh-note"
                  type="text"
                  value={weighNote}
                  onChange={(e) => setWeighNote(e.target.value)}
                  placeholder="Penjelasan tambahan bila diperlukan"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                />
              </div>

              {/* Foto bukti timbangan opsional */}
              <div className="rounded-lg bg-[var(--beige)]/70 border border-[var(--navy)]/12 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--navy)]">
                      Foto bukti timbangan (opsional)
                    </p>
                    <p className="text-[11px] text-[var(--navy)]/75">
                      Tampil di halaman persetujuan tagihan pelanggan untuk
                      transparansi berat aktual.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[var(--white)] border border-[var(--navy)]/20 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--sky)]/40 cursor-pointer">
                    <Camera className="w-4 h-4 text-[var(--teal)]" />
                    <span>
                      {uploadingPhoto
                        ? "Mengunggah..."
                        : weighingPhotoUrl
                          ? "Ganti foto"
                          : "Ambil / pilih foto"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      disabled={uploadingPhoto}
                      onChange={(e) => void handleUploadWeighingPhoto(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                {weighingPhotoUrl ? (
                  <div className="flex items-start gap-3 pt-1">
                    <a
                      href={weighingPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-24 h-24 rounded-lg overflow-hidden border border-[var(--navy)]/15 bg-white shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={weighingPhotoUrl}
                        alt="Pratinjau bukti timbangan"
                        className="w-full h-full object-cover"
                      />
                    </a>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-[var(--navy)]">
                        Foto terlampir dan siap disimpan.
                      </p>
                      <button
                        type="button"
                        onClick={() => setWeighingPhotoUrl(null)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Hapus foto
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[var(--navy)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveInStoreNow}
                  onChange={(e) => setApproveInStoreNow(e.target.checked)}
                  className="accent-[var(--navy)]"
                />
                <span>
                  Pelanggan menyetujui langsung di gerai saat ini (catat waktu &
                  petugas)
                </span>
              </label>

              <button
                type="submit"
                disabled={busy !== null}
                className="btn-primary w-full sm:w-auto"
              >
                {busy === "WEIGH"
                  ? "Menyimpan hasil timbang..."
                  : "Simpan hasil timbang & kirim tagihan"}
              </button>

              {/* Pengembalian tanpa proses bila tagihan ditolak */}
              {order.laundryStatus === "REVISION_REQUESTED" ||
              order.laundryStatus === "AWAITING_APPROVAL" ? (
                <div className="pt-4 border-t border-[var(--sky)] space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--navy)]">
                    Bila pelanggan batal setelah penolakan tagihan (pengembalian
                    Rp0 tanpa dicuci):
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder="Alasan & bukti serah terima kembali"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!returnReason.trim() || busy !== null}
                      onClick={() =>
                        void runApi(
                          "RETURN_UNPROC",
                          `/api/admin/orders/${order.id}/return-unprocessed`,
                          {
                            handedOverTo: handedOverTo || order.customerName,
                            reason: returnReason,
                          },
                          "Barang dicatat dikembalikan tanpa diproses (Rp0)."
                        )
                      }
                      className="btn-secondary text-xs min-h-[40px]"
                    >
                      Kembalikan tanpa proses
                    </button>
                  </div>
                </div>
              ) : null}
            </form>
          ) : null}

          {/* FORM PENERIMAAN TUNAI */}
          {canReceiveCash ? (
            <form
              onSubmit={handleCashSubmit}
              className="rounded-xl bg-[var(--white)] border-2 border-[var(--navy)] p-5 sm:p-6 space-y-4"
            >
              <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
                Terima Pembayaran Tunai ({formatRupiah(billNow)})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="cash-tendered"
                    className="block text-xs font-semibold text-[var(--navy)] mb-1"
                  >
                    Uang diserahkan pelanggan (Rp)
                  </label>
                  <input
                    id="cash-tendered"
                    type="number"
                    min={billNow}
                    step="500"
                    required
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 text-base font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cash-channel"
                    className="block text-xs font-semibold text-[var(--navy)] mb-1"
                  >
                    Cara serah terima
                  </label>
                  <select
                    id="cash-channel"
                    value={cashChannel}
                    onChange={(e) =>
                      setCashChannel(
                        e.target.value as "STORE_COUNTER" | "COURIER_DELIVERY"
                      )
                    }
                    className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
                  >
                    <option value="STORE_COUNTER">Di kasir gerai</option>
                    <option value="COURIER_DELIVERY">
                      Diterima kurir saat pengantaran
                    </option>
                  </select>
                </div>
              </div>

              <div className="rounded-lg bg-[var(--beige)] p-3.5 flex items-center justify-between text-sm">
                <span>Uang kembali (tidak masuk penerimaan kas)</span>
                <strong className="text-lg tabular-nums">
                  {formatRupiah(computedChange)}
                </strong>
              </div>

              {(order.laundryStatus === "READY_FOR_PICKUP" ||
                order.laundryStatus === "OUT_FOR_DELIVERY") && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm text-[var(--navy)]">
                    <input
                      type="checkbox"
                      checked={completeWithCash}
                      onChange={(e) => setCompleteWithCash(e.target.checked)}
                      className="accent-[var(--navy)]"
                    />
                    <span>Sekaligus catat serah terima & tutup Selesai</span>
                  </label>
                  {completeWithCash ? (
                    <input
                      type="text"
                      value={handedOverTo}
                      onChange={(e) => setHandedOverTo(e.target.value)}
                      placeholder="Nama penerima cucian"
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
                    />
                  ) : null}
                </div>
              )}

              <input
                type="text"
                value={cashNote}
                onChange={(e) => setCashNote(e.target.value)}
                placeholder="Catatan kasir (opsional)"
                className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
              />

              <button
                type="submit"
                disabled={busy !== null}
                className="btn-primary w-full sm:w-auto"
              >
                {busy === "CASH"
                  ? "Mencatat penerimaan kas..."
                  : `Terima tunai ${formatRupiah(billNow)}`}
              </button>
            </form>
          ) : null}

          {/* TIMELINE & RIWAYAT PENAWARAN */}
          <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4">
            <h2 className="font-heading text-lg font-bold text-[var(--navy)]">
              Riwayat Tahap & Penawaran Tagihan
            </h2>
            {order.quoteVersions.length > 0 ? (
              <div className="space-y-2 pb-4 border-b border-[var(--sky)]">
                {order.quoteVersions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-lg bg-[var(--beige)]/65 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-semibold text-[var(--navy)]">
                      <span>
                        Versi v{q.versionNumber} ({q.status})
                      </span>
                      <span className="tabular-nums">
                        {formatRupiah(q.totalAmount)} (
                        {q.differenceAmount >= 0 ? "+" : ""}
                        {formatRupiah(q.differenceAmount)})
                      </span>
                    </div>
                    <p className="text-[var(--navy)]">{q.differenceExplanation}</p>
                    {q.customerResponseNote ? (
                      <p className="text-[#991B1B] font-medium">
                        Catatan pelanggan: {q.customerResponseNote}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            <ol className="space-y-3 border-l-2 border-[var(--sky)] pl-4 text-xs">
              {order.statusEvents.map((ev) => (
                <li key={ev.id}>
                  <p className="font-medium text-sm text-[var(--navy)]">
                    {ev.publicMessage}
                  </p>
                  <p className="text-[var(--navy)] tabular-nums">
                    {formatDateTimeID(ev.createdAt, timezone)}
                    {ev.actorName ? ` · ${ev.actorName}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* KOLOM KANAN: RINGKASAN BIAYA, DIGITAL & REKONSILIASI */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 space-y-3 text-sm">
            <h2 className="font-heading text-base font-bold text-[var(--navy)]">
              Ringkasan & Perawatan
            </h2>
            <div className="space-y-1.5 text-xs bg-[var(--beige)] rounded-lg p-3.5">
              {order.turnaroundNameSnapshot ? (
                <p>
                  <strong>Waktu pengerjaan:</strong>{" "}
                  <span className="px-2 py-0.5 rounded bg-[var(--navy)] text-white font-semibold">
                    {order.turnaroundNameSnapshot}
                  </span>{" "}
                  {order.turnaroundPricePerKgSnapshot
                    ? `(${formatRupiah(order.turnaroundPricePerKgSnapshot)}/kg)`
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
              <p className="tabular-nums text-[var(--teal)]">
                {order.productionStartedAt
                  ? `Mulai proses aktual: ${formatDateTimeID(order.productionStartedAt, timezone)}`
                  : "Belum mulai proses. Jam siap dihitung ulang saat tombol Mulai proses ditekan."}
              </p>
              <p className="tabular-nums">
                <strong>Jadwal tiba di rumah:</strong>{" "}
                {deliveryTrip?.scheduledDate
                  ? `${deliveryTrip.scheduledDate} (${deliveryTrip.windowStart}–${deliveryTrip.windowEnd})`
                  : order.fulfillmentMode === "PICKUP_DELIVERY"
                    ? "Belum dijadwalkan kurir"
                    : "Ambil di gerai"}
              </p>
              <p className="pt-1 border-t border-[var(--navy)]/10">
                <strong>Pewangi:</strong> {order.fragrancePreference}
              </p>
              <p>
                <strong>Catatan perawatan:</strong>{" "}
                {order.careNotes || "Tidak ada"}
              </p>
              <p>
                <strong>Jumlah kantong:</strong> {order.bagCount}
              </p>
              {order.weighingPhotoUrl ? (
                <div className="pt-2 border-t border-[var(--navy)]/10 space-y-1.5">
                  <p className="font-semibold text-[var(--navy)]">
                    Foto bukti timbangan:
                  </p>
                  <a
                    href={order.weighingPhotoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full max-w-[220px] overflow-hidden rounded-lg border border-[var(--navy)]/15 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={order.weighingPhotoUrl}
                      alt={`Foto bukti timbangan pesanan ${order.orderNumber}`}
                      className="w-full h-36 object-cover"
                    />
                  </a>
                </div>
              ) : null}
            </div>
            <div className="space-y-1 pt-2 border-t border-[var(--sky)]">
              <div className="flex justify-between">
                <span>Estimasi awal</span>
                <span className="tabular-nums">
                  {formatRupiah(order.estimatedTotal)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-base">
                <span>Tagihan final</span>
                <span className="tabular-nums">
                  {order.finalTotal != null
                    ? formatRupiah(order.finalTotal)
                    : "Menunggu timbang"}
                </span>
              </div>
            </div>

            {order.cashReceipt ? (
              <div className="rounded-lg bg-[var(--sky)]/50 p-3.5 text-xs space-y-1 tabular-nums">
                <p className="font-semibold text-[var(--navy)]">
                  Kas Tunai Diterima
                </p>
                <p>
                  Tagihan {formatRupiah(order.cashReceipt.billAmount)} · Bayar{" "}
                  {formatRupiah(order.cashReceipt.cashTendered)} · Kembali{" "}
                  {formatRupiah(order.cashReceipt.changeAmount)}
                </p>
                <p>
                  {order.cashReceipt.receivedByName} ·{" "}
                  {formatDateTimeID(order.cashReceipt.receivedAt, timezone)}
                </p>
              </div>
            ) : null}
          </section>

          {/* PERJALANAN */}
          {order.trips.length > 0 ? (
            <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 space-y-3 text-xs">
              <h2 className="font-heading text-base font-bold text-[var(--navy)]">
                Log Perjalanan Jemput / Antar
              </h2>
              {[pickupTrip, deliveryTrip].filter(Boolean).map((trip) => (
                <div
                  key={trip!.id}
                  className="rounded-lg bg-[var(--beige)]/60 p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">
                      {trip!.tripType === "PICKUP" ? "Penjemputan" : "Pengantaran"}
                    </span>
                    <TripStatusBadge status={trip!.status} />
                  </div>
                  <p className="tabular-nums">
                    Jadwal:{" "}
                    {trip!.scheduledDate
                      ? `${trip!.scheduledDate} (${trip!.windowStart}–${trip!.windowEnd})`
                      : "Belum dijadwalkan"}
                  </p>
                  {trip!.courierName ? <p>Kurir: {trip!.courierName}</p> : null}
                  {trip!.attempts.length > 0 ? (
                    <ul className="pt-1.5 border-t border-[var(--navy)]/10 space-y-1">
                      {trip!.attempts.map((a) => (
                        <li key={a.id}>
                          Percobaan #{a.attemptNumber}: {a.outcome} ({a.note})
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}

          {/* PEMBAYARAN DIGITAL & REKONSILIASI */}
          <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-bold text-[var(--navy)] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[var(--teal)]" />
                Rekonsiliasi Digital
              </h2>
            </div>

            {order.paymentMethod === "DIGITAL" &&
            order.approvedQuoteVersion != null &&
            order.paymentStatus !== "PAID_DIGITAL" ? (
              <div className="space-y-2">
                {!digitalConfigured ? (
                  <p className="text-xs text-[var(--navy)] bg-[var(--beige)] rounded-lg p-3">
                    Pembayaran digital belum diaktifkan toko (kunci Midtrans
                    kosong). Anda dapat mengalihkan pesanan ini ke tunai.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void runApi(
                          "CREATE_SNAP",
                          `/api/orders/${order.id}/payments/checkout`,
                          {},
                          "Tautan checkout Midtrans siap."
                        )
                      }
                      className="btn-primary text-xs min-h-[38px]"
                    >
                      Buat / tampilkan tautan Snap
                    </button>
                    {order.paymentAttempts.length > 0 ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() =>
                          void runApi(
                            "SYNC_SNAP",
                            `/api/orders/${order.id}/payments/sync`,
                            {},
                            "Status Midtrans disinkronkan."
                          )
                        }
                        className="btn-secondary text-xs min-h-[38px]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Periksa status
                      </button>
                    ) : null}
                  </div>
                )}
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void runApi(
                      "TO_CASH",
                      `/api/orders/${order.id}/payments/switch-cash`,
                      {},
                      "Dialihkan ke metode tunai."
                    )
                  }
                  className="text-xs font-semibold text-[var(--navy)] underline cursor-pointer"
                >
                  Alihkan tagihan ke metode tunai
                </button>
              </div>
            ) : null}

            {order.paymentAttempts.length > 0 ? (
              <div className="space-y-2.5 text-xs">
                {order.paymentAttempts.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-lg bg-[var(--beige)]/70 p-3 space-y-1"
                  >
                    <div className="flex justify-between font-semibold">
                      <span className="tabular-nums">{att.merchantReference}</span>
                      <span className="tabular-nums">
                        {formatRupiah(att.grossAmount)}
                      </span>
                    </div>
                    <p>
                      Status:{" "}
                      <strong>
                        {PAYMENT_ATTEMPT_LABELS[att.status] || att.status}
                      </strong>
                      {att.paymentType ? ` (${att.paymentType})` : ""}
                    </p>
                    {att.redirectUrl && att.status !== "PAID" ? (
                      <a
                        href={att.redirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block underline font-semibold text-[var(--teal)] break-all"
                      >
                        Buka tautan checkout Midtrans
                      </a>
                    ) : null}
                    {att.providerEvents.length > 0 ? (
                      <ul className="pt-1 border-t border-[var(--navy)]/10 space-y-0.5 text-[11px]">
                        {att.providerEvents.map((pe) => (
                          <li key={pe.id}>
                            [{pe.source}] {pe.providerStatus} →{" "}
                            {pe.processingOutcome}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--navy)]">
                Belum ada percobaan pembayaran digital.
              </p>
            )}

            {/* Koreksi dana (refund / reversal / selisih) */}
            <div className="pt-3 border-t border-[var(--sky)] space-y-2.5">
              <p className="text-xs font-semibold text-[var(--navy)]">
                Catat Koreksi Dana (Refund / Reversal / Selisih)
              </p>
              {order.paymentCorrections.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-xs text-[#991B1B]"
                >
                  <strong>{c.correctionType}</strong>:{" "}
                  <span className="tabular-nums">{formatRupiah(c.amount)}</span>{" "}
                  · {c.reason} ({c.recordedByName})
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={corrType}
                  onChange={(e) =>
                    setCorrType(
                      e.target.value as
                        | "REFUND"
                        | "REVERSAL"
                        | "DISCREPANCY"
                        | "MANUAL_ADJUSTMENT"
                    )
                  }
                  className="min-h-[38px] px-2 rounded-lg border border-[var(--navy)]/25 text-xs bg-white"
                >
                  <option value="REFUND">Refund (-)</option>
                  <option value="REVERSAL">Reversal (-)</option>
                  <option value="DISCREPANCY">Selisih</option>
                  <option value="MANUAL_ADJUSTMENT">Penyesuaian</option>
                </select>
                <input
                  type="number"
                  value={corrAmount}
                  onChange={(e) => setCorrAmount(e.target.value)}
                  placeholder="Nominal (mis. -5000)"
                  className="min-h-[38px] px-2.5 rounded-lg border border-[var(--navy)]/25 text-xs tabular-nums"
                />
              </div>
              <input
                type="text"
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Alasan koreksi yang terkonfirmasi"
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--navy)]/25 text-xs"
              />
              <button
                type="button"
                disabled={!corrAmount || !corrReason.trim() || busy !== null}
                onClick={() =>
                  void runApi(
                    "CORR",
                    `/api/admin/orders/${order.id}/corrections`,
                    {
                      correctionType: corrType,
                      amount: Math.round(Number(corrAmount)),
                      reason: corrReason,
                    },
                    "Koreksi dana dicatat untuk rekonsiliasi."
                  )
                }
                className="btn-secondary text-xs min-h-[38px]"
              >
                Simpan koreksi dana
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
