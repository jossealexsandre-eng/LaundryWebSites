"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  MapPin,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import type { CatalogServiceItem } from "@/components/PriceCalculator";
import { TurnaroundSelector } from "@/components/TurnaroundSelector";
import type {
  TurnaroundAvailabilityResult,
  TurnaroundPackageDto,
} from "@/lib/domain/turnaround";
import {
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
} from "@/lib/draft-storage";
import {
  formatDateKeyID,
  formatDateTimeID,
  formatQty,
  formatRupiah,
} from "@/lib/format";

interface ZoneWithTemplates {
  id: string;
  name: string;
  kelurahanList: string;
  postalCodes: string;
  pickupFee: number;
  deliveryFee: number;
}

interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  streetAddress: string;
  kelurahan: string;
  kecamatan: string;
  postalCode: string;
  zoneId: string | null;
  notes: string | null;
  isDefault: boolean;
}

interface SlotItem {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  reservedCount: number;
  remaining: number;
  isAvailable: boolean;
}

interface BookingWizardProps {
  store: {
    storeName: string;
    address: string;
    timezone: string;
    allowCash: boolean;
    allowDigital: boolean;
    allowSelfDropoff: boolean;
    allowPickupDelivery: boolean;
  };
  digitalConfigured: boolean;
  services: CatalogServiceItem[];
  zones: ZoneWithTemplates[];
  turnaroundPackages: TurnaroundPackageDto[];
  todayKey: string;
  actor: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    defaultFragrance: string | null;
    defaultCareNote: string | null;
    addresses: SavedAddress[];
  } | null;
}

interface DraftRow {
  rowKey: string;
  serviceId: string;
  speedTier: "REGULAR" | "EXPRESS";
  estimatedQty: string;
  careNote: string;
}

interface ServerCalc {
  lines: Array<{
    lineId: string;
    serviceName: string;
    pricingUnit: "KG" | "ITEM";
    rawQty: number;
    billableQty: number;
    minimumApplied: boolean;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  pickupFee: number;
  deliveryFee: number;
  total: number;
  turnaroundPackage?: TurnaroundPackageDto | null;
  estimatedReadyAt?: string | null;
}

const FRAGRANCE_OPTIONS = [
  "Tanpa pewangi",
  "Katun lembut (ringan)",
  "Lavender segar (ringan)",
];

export function BookingWizard({
  store,
  digitalConfigured,
  services,
  zones,
  turnaroundPackages,
  todayKey,
  actor,
}: BookingWizardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [hydrated, setHydrated] = useState(false);

  const defaultService = services[0];
  const defaultAddr =
    actor?.addresses.find((a) => a.isDefault) || actor?.addresses[0] || null;
  const defaultTurnaroundCode =
    turnaroundPackages.find((p) => p.isRecommended)?.code ||
    turnaroundPackages[0]?.code ||
    "REGULER_2D";

  // Step 1 state
  const [rows, setRows] = useState<DraftRow[]>(() =>
    defaultService
      ? [
          {
            rowKey: "init-1",
            serviceId: defaultService.id,
            speedTier: "REGULAR",
            estimatedQty:
              defaultService.pricingUnit === "KG" ? "2.40" : "1",
            careNote: "",
          },
        ]
      : []
  );
  const [turnaroundCode, setTurnaroundCode] = useState(defaultTurnaroundCode);
  const [productionSlotId, setProductionSlotId] = useState("");
  const [productionDate, setProductionDate] = useState(todayKey);
  const [turnaroundAvail, setTurnaroundAvail] =
    useState<TurnaroundAvailabilityResult | null>(null);
  const [fragrancePreference, setFragrancePreference] = useState(
    actor?.defaultFragrance || "Tanpa pewangi"
  );
  const [careNotes, setCareNotes] = useState(actor?.defaultCareNote || "");

  // Step 2 state
  const [fulfillmentMode, setFulfillmentMode] = useState<
    "PICKUP_DELIVERY" | "SELF_DROPOFF"
  >(store.allowPickupDelivery ? "PICKUP_DELIVERY" : "SELF_DROPOFF");
  const [zoneId, setZoneId] = useState(
    defaultAddr?.zoneId || zones[0]?.id || ""
  );
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    defaultAddr?.id || ""
  );
  const [recipientName, setRecipientName] = useState(
    defaultAddr?.recipientName || actor?.name || ""
  );
  const [phone, setPhone] = useState(
    defaultAddr?.phone || actor?.phone || ""
  );
  const [streetAddress, setStreetAddress] = useState(
    defaultAddr?.streetAddress || ""
  );
  const [kelurahan, setKelurahan] = useState(defaultAddr?.kelurahan || "");
  const [kecamatan, setKecamatan] = useState(defaultAddr?.kecamatan || "");
  const [postalCode, setPostalCode] = useState(defaultAddr?.postalCode || "");
  const [addressNotes, setAddressNotes] = useState(defaultAddr?.notes || "");
  const [areaLookupError, setAreaLookupError] = useState<string | null>(null);

  const [slotDate, setSlotDate] = useState(todayKey);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotLoading, setSlotLoading] = useState(false);
  const [slotClosedReason, setSlotClosedReason] = useState<string | null>(null);
  const [slotId, setSlotId] = useState("");

  // Step 3 state
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "DIGITAL">(
    store.allowCash ? "CASH" : "DIGITAL"
  );
  const [calc, setCalc] = useState<ServerCalc | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [alternativeSlots, setAlternativeSlots] = useState<SlotItem[]>([]);
  const [idempotencyKey] = useState(
    () => `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  // Hydrate from URL params or saved draft (preserves choices across login!)
  useEffect(() => {
    const draft = loadBookingDraft();
    const paramServiceSlug = searchParams.get("service");
    const paramMode = searchParams.get("mode");
    const paramZone = searchParams.get("zoneId");
    const paramSlot = searchParams.get("slotId");
    const paramDate = searchParams.get("date");
    const paramStep = searchParams.get("step");

    if (draft) {
      if (draft.items.length > 0) {
        const validRows = draft.items
          .filter((item) => services.some((s) => s.id === item.serviceId))
          .map((item, i) => ({
            rowKey: `draft-${i}`,
            serviceId: item.serviceId,
            speedTier: item.speedTier,
            estimatedQty: String(item.estimatedQty),
            careNote: item.careNote || "",
          }));
        if (validRows.length > 0) setRows(validRows);
      }
      if (draft.fulfillmentMode) setFulfillmentMode(draft.fulfillmentMode);
      if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
      if (
        draft.turnaroundPackageCode &&
        turnaroundPackages.some((p) => p.code === draft.turnaroundPackageCode)
      ) {
        setTurnaroundCode(draft.turnaroundPackageCode);
      }
      if (draft.productionSlotId) setProductionSlotId(draft.productionSlotId);
      if (draft.productionDate) setProductionDate(draft.productionDate);
      if (draft.fragrancePreference)
        setFragrancePreference(draft.fragrancePreference);
      if (draft.careNotes !== undefined) setCareNotes(draft.careNotes);
      if (draft.zoneId && zones.some((z) => z.id === draft.zoneId)) {
        setZoneId(draft.zoneId);
      }
      if (draft.slotDate) setSlotDate(draft.slotDate);
      if (draft.slotId) setSlotId(draft.slotId);
      if (draft.recipientName) setRecipientName(draft.recipientName);
      if (draft.phone) setPhone(draft.phone);
      if (draft.streetAddress) setStreetAddress(draft.streetAddress);
      if (draft.kelurahan) setKelurahan(draft.kelurahan);
      if (draft.kecamatan) setKecamatan(draft.kecamatan);
      if (draft.postalCode) setPostalCode(draft.postalCode);
      if (draft.addressNotes) setAddressNotes(draft.addressNotes);
    }

    if (paramServiceSlug) {
      const matchedSvc = services.find((s) => s.slug === paramServiceSlug);
      if (matchedSvc) {
        setRows([
          {
            rowKey: "param-svc",
            serviceId: matchedSvc.id,
            speedTier: "REGULAR",
            estimatedQty: String(matchedSvc.minimumQty),
            careNote: "",
          },
        ]);
      }
    }
    if (paramMode === "SELF_DROPOFF" || paramMode === "PICKUP_DELIVERY") {
      setFulfillmentMode(paramMode);
    }
    if (paramZone && zones.some((z) => z.id === paramZone)) {
      setZoneId(paramZone);
    }
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      setSlotDate(paramDate);
    }
    if (paramSlot) {
      setSlotId(paramSlot);
    }
    if (paramStep === "3") {
      setStep(3);
    } else if (paramStep === "2") {
      setStep(2);
    }

    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist draft whenever fields change
  useEffect(() => {
    if (!hydrated) return;
    const validItems = rows
      .map((r) => ({
        serviceId: r.serviceId,
        speedTier: r.speedTier,
        estimatedQty: Number(r.estimatedQty.replace(",", ".")),
        careNote: r.careNote || undefined,
      }))
      .filter(
        (i) => i.serviceId && Number.isFinite(i.estimatedQty) && i.estimatedQty > 0
      );

    saveBookingDraft({
      fulfillmentMode,
      paymentMethod,
      turnaroundPackageCode: turnaroundCode,
      productionSlotId: productionSlotId || undefined,
      productionDate: productionDate || undefined,
      zoneId,
      slotId,
      slotDate,
      items: validItems,
      fragrancePreference,
      careNotes,
      recipientName,
      phone,
      streetAddress,
      kelurahan,
      kecamatan,
      postalCode,
      addressNotes,
    });
  }, [
    hydrated,
    rows,
    fulfillmentMode,
    paymentMethod,
    turnaroundCode,
    productionSlotId,
    productionDate,
    zoneId,
    slotId,
    slotDate,
    fragrancePreference,
    careNotes,
    recipientName,
    phone,
    streetAddress,
    kelurahan,
    kecamatan,
    postalCode,
    addressNotes,
  ]);

  // Fetch available slots when zoneId or slotDate changes
  useEffect(() => {
    if (fulfillmentMode !== "PICKUP_DELIVERY" || !zoneId || !slotDate) return;
    let cancelled = false;
    setSlotLoading(true);
    setSlotClosedReason(null);

    fetch(
      `/api/public/slots?zoneId=${encodeURIComponent(zoneId)}&date=${encodeURIComponent(slotDate)}&tripType=PICKUP&includeFull=true`
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.isOpen) {
          setSlots([]);
          setSlotClosedReason(
            data.closedReason || "Gerai tutup pada tanggal yang dipilih."
          );
          setSlotId("");
        } else {
          const list = (data.slots || []) as SlotItem[];
          setSlots(list);
          // Keep current slotId if still available in list
          if (!list.some((s) => s.id === slotId && s.isAvailable)) {
            const firstAvail = list.find((s) => s.isAvailable);
            setSlotId(firstAvail?.id || "");
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlotClosedReason("Gagal memuat slot jadwal. Periksa koneksi Anda.");
        }
      })
      .finally(() => {
        if (!cancelled) setSlotLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfillmentMode, zoneId, slotDate]);

  // Server calculation for summary
  const parsedItems = useMemo(
    () =>
      rows
        .map((r) => ({
          serviceId: r.serviceId,
          speedTier: r.speedTier,
          qty: Number(r.estimatedQty.replace(",", ".")),
          careNote: r.careNote,
        }))
        .filter((i) => i.serviceId && Number.isFinite(i.qty) && i.qty > 0),
    [rows]
  );

  const { kgServiceIds, totalKgWeight, hasItemServices } = useMemo(() => {
    const kgIds: string[] = [];
    let kgSum = 0;
    let hasItem = false;
    for (const item of parsedItems) {
      const svc = services.find((s) => s.id === item.serviceId);
      if (svc?.pricingUnit === "KG") {
        kgIds.push(svc.id);
        kgSum += item.qty;
      } else if (svc?.pricingUnit === "ITEM") {
        hasItem = true;
      }
    }
    return {
      kgServiceIds: kgIds,
      totalKgWeight: kgSum,
      hasItemServices: hasItem,
    };
  }, [parsedItems, services]);

  useEffect(() => {
    if (!parsedItems.length) {
      setCalc(null);
      return;
    }
    const controller = new AbortController();
    fetch("/api/public/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fulfillmentMode,
        zoneId: fulfillmentMode === "PICKUP_DELIVERY" ? zoneId : null,
        turnaroundPackageCode: kgServiceIds.length > 0 ? turnaroundCode : null,
        requestedDate: productionDate || undefined,
        items: parsedItems.map((i) => ({
          serviceId: i.serviceId,
          speedTier: i.speedTier,
          qty: i.qty,
        })),
      }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setCalc(d as ServerCalc);
      })
      .catch(() => {});

    return () => controller.abort();
  }, [
    parsedItems,
    fulfillmentMode,
    zoneId,
    turnaroundCode,
    productionDate,
    kgServiceIds.length,
  ]);

  const goToStep = (next: 1 | 2 | 3) => {
    setSubmitError(null);
    setStep(next);
    requestAnimationFrame(() => {
      stepHeadingRef.current?.focus();
    });
  };

  const applySavedAddress = (addr: SavedAddress) => {
    setSelectedAddressId(addr.id);
    setRecipientName(addr.recipientName);
    setPhone(addr.phone);
    setStreetAddress(addr.streetAddress);
    setKelurahan(addr.kelurahan);
    setKecamatan(addr.kecamatan);
    setPostalCode(addr.postalCode);
    setAddressNotes(addr.notes || "");
    if (addr.zoneId && zones.some((z) => z.id === addr.zoneId)) {
      setZoneId(addr.zoneId);
      setAreaLookupError(null);
    } else {
      setAreaLookupError(
        "Alamat tersimpan ini berada di luar cakupan antar-jemput saat ini. Anda dapat memilih gerai atau alamat lain."
      );
    }
  };

  const validateAreaByInput = async (q: string) => {
    if (!q.trim()) return;
    try {
      const res = await fetch(
        `/api/public/area-check?q=${encodeURIComponent(q.trim())}`
      );
      const data = await res.json();
      if (data.covered && data.zone?.id) {
        setZoneId(data.zone.id);
        setAreaLookupError(null);
      } else {
        setAreaLookupError(
          data.message ||
            "Kelurahan/kode pos di luar cakupan antar-jemput. Pilih mode antar & ambil di gerai."
        );
      }
    } catch {
      // ignore
    }
  };

  const validateStep1 = (): string | null => {
    if (!parsedItems.length) {
      return "Pilih minimal satu layanan dengan perkiraan berat/potong lebih dari 0.";
    }
    if (
      kgServiceIds.length > 0 &&
      turnaroundAvail &&
      !turnaroundAvail.available
    ) {
      const pickedNextSlot =
        productionSlotId &&
        turnaroundAvail.nextSlots.some((ns) => ns.id === productionSlotId);
      if (!pickedNextSlot) {
        return (
          turnaroundAvail.reason ||
          "Slot paket kilat belum tersedia. Pilih slot berikutnya atau setujui penggantian paket."
        );
      }
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    if (phone.trim().length < 8) {
      return "Masukkan nomor ponsel/WhatsApp aktif minimal 8 digit.";
    }
    if (fulfillmentMode === "PICKUP_DELIVERY") {
      if (!zoneId) {
        return "Pilih zona cakupan antar-jemput yang sesuai alamat Anda.";
      }
      if (!streetAddress.trim() || streetAddress.trim().length < 5) {
        return "Lengkapi alamat jalan penjemputan secara jelas.";
      }
      if (!slotId) {
        return "Pilih slot jadwal penjemputan yang masih tersedia.";
      }
    }
    return null;
  };

  const handleSubmitOrder = async (overrideSlotId?: string) => {
    setSubmitError(null);
    setAlternativeSlots([]);

    const err1 = validateStep1();
    if (err1) {
      setSubmitError(err1);
      goToStep(1);
      return;
    }
    const err2 = validateStep2();
    if (err2 && !overrideSlotId) {
      setSubmitError(err2);
      goToStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          fulfillmentMode,
          paymentMethod,
          turnaroundPackageCode:
            kgServiceIds.length > 0 ? turnaroundCode : undefined,
          productionSlotId:
            kgServiceIds.length > 0 && productionSlotId
              ? productionSlotId
              : undefined,
          productionDate:
            kgServiceIds.length > 0 && productionDate
              ? productionDate
              : undefined,
          items: parsedItems.map((i) => ({
            serviceId: i.serviceId,
            speedTier: i.speedTier,
            estimatedQty: i.qty,
            careNote: i.careNote || undefined,
          })),
          fragrancePreference,
          careNotes: careNotes.trim() || undefined,
          zoneId: fulfillmentMode === "PICKUP_DELIVERY" ? zoneId : undefined,
          slotId:
            fulfillmentMode === "PICKUP_DELIVERY"
              ? overrideSlotId || slotId
              : undefined,
          recipientName: recipientName.trim() || actor?.name,
          phone: phone.trim(),
          streetAddress: streetAddress.trim() || undefined,
          kelurahan: kelurahan.trim() || undefined,
          kecamatan: kecamatan.trim() || undefined,
          postalCode: postalCode.trim() || undefined,
          addressNotes: addressNotes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SLOT_FULL" && Array.isArray(data.details?.alternatives)) {
          setAlternativeSlots(data.details.alternatives as SlotItem[]);
        }
        setSubmitError(data.error || "Gagal membuat pesanan. Periksa isian Anda.");
        return;
      }

      clearBookingDraft();
      router.push(`/akun/pesanan/${data.order.id}?created=1`);
      router.refresh();
    } catch {
      setSubmitError("Koneksi terputus saat mengirim pesanan. Coba kirim ulang.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedZone = zones.find((z) => z.id === zoneId);
  const selectedSlot = slots.find((s) => s.id === slotId);

  return (
    <div className="space-y-8">
      {/* Indikator langkah */}
      <nav aria-label="Tahap pemesanan" className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          { num: 1 as const, label: "1. Layanan" },
          { num: 2 as const, label: "2. Jadwal & Alamat" },
          { num: 3 as const, label: "3. Ringkasan" },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num < step) goToStep(item.num);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors flex items-center justify-center gap-1.5 ${
                active
                  ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                  : completed
                    ? "bg-[var(--sky)] text-[var(--navy)] border-[var(--teal)] cursor-pointer"
                    : "bg-[var(--white)] text-[var(--navy)] border-[var(--navy)]/20"
              }`}
            >
              {completed ? <Check className="w-4 h-4 shrink-0" /> : null}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* LANGKAH 1: PILIH LAYANAN & PERAWATAN */}
      {step === 1 && (
        <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-8 space-y-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-heading text-xl sm:text-2xl font-bold text-[var(--navy)] focus:outline-none"
          >
            Pilih layanan dan perkiraan cucian
          </h2>

          <div className="space-y-3.5">
            {rows.map((row, idx) => {
              const svc = services.find((s) => s.id === row.serviceId);
              return (
                <div
                  key={row.rowKey}
                  className="rounded-xl bg-[var(--beige)]/70 border border-[var(--navy)]/12 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className={svc?.pricingUnit === "ITEM" ? "sm:col-span-5" : "sm:col-span-8"}>
                      <label
                        htmlFor={`book-svc-${row.rowKey}`}
                        className="block text-xs font-semibold text-[var(--navy)] mb-1"
                      >
                        Layanan #{idx + 1}
                      </label>
                      <select
                        id={`book-svc-${row.rowKey}`}
                        value={row.serviceId}
                        onChange={(e) => {
                          const next = services.find((s) => s.id === e.target.value);
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? {
                                    ...r,
                                    serviceId: e.target.value,
                                    speedTier: "REGULAR",
                                    estimatedQty:
                                      next?.pricingUnit === "KG"
                                        ? String(next.minimumQty)
                                        : "1",
                                  }
                                : r
                            )
                          );
                        }}
                        className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
                      >
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} (
                            {s.pricingUnit === "KG"
                              ? `Kiloan, min. ${formatQty(s.minimumQty, "KG")}`
                              : `${formatRupiah(s.priceAmount)}/potong`}
                            )
                          </option>
                        ))}
                      </select>
                    </div>

                    {svc?.pricingUnit === "ITEM" ? (
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`book-speed-${row.rowKey}`}
                          className="block text-xs font-semibold text-[var(--navy)] mb-1"
                        >
                          Durasi satuan
                        </label>
                        <select
                          id={`book-speed-${row.rowKey}`}
                          value={row.speedTier}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? {
                                      ...r,
                                      speedTier: e.target.value as
                                        | "REGULAR"
                                        | "EXPRESS",
                                    }
                                  : r
                              )
                            )
                          }
                          className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
                        >
                          <option value="REGULAR">
                            Reguler ({svc?.estimatedHours ?? 72}j)
                          </option>
                          {svc?.expressAvailable && svc.expressPriceAmount ? (
                            <option value="EXPRESS">
                              Ekspres ({svc.expressHours ?? 36}j ·{" "}
                              {formatRupiah(svc.expressPriceAmount)})
                            </option>
                          ) : null}
                        </select>
                      </div>
                    ) : null}

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`book-qty-${row.rowKey}`}
                        className="block text-xs font-semibold text-[var(--navy)] mb-1"
                      >
                        Perkiraan ({svc?.pricingUnit === "KG" ? "kg" : "potong"})
                      </label>
                      <input
                        id={`book-qty-${row.rowKey}`}
                        type="number"
                        step={svc?.pricingUnit === "KG" ? "0.1" : "1"}
                        min={svc?.pricingUnit === "KG" ? "0.1" : "1"}
                        value={row.estimatedQty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, estimatedQty: e.target.value }
                                : r
                            )
                          )
                        }
                        className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)] tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      {rows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.filter((r) => r.rowKey !== row.rowKey)
                            )
                          }
                          aria-label={`Hapus layanan ${idx + 1}`}
                          className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/20 bg-[var(--white)] hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => {
                if (!defaultService) return;
                setRows((prev) => [
                  ...prev,
                  {
                    rowKey: `row-${Date.now()}`,
                    serviceId: defaultService.id,
                    speedTier: "REGULAR",
                    estimatedQty:
                      defaultService.pricingUnit === "KG" ? "2.00" : "1",
                    careNote: "",
                  },
                ]);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-[var(--teal)] text-sm font-semibold text-[var(--navy)] hover:bg-[var(--sky)]/40 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[var(--teal)]" />
              Tambah layanan
            </button>
          </div>

          {/* PILIH WAKTU PENGERJAAN — tampil setelah memilih layanan kiloan */}
          {turnaroundPackages.length > 0 ? (
            <TurnaroundSelector
              packages={turnaroundPackages}
              selectedCode={turnaroundCode}
              onSelectCode={(code) => {
                setTurnaroundCode(code);
                setProductionSlotId("");
                setSubmitError(null);
              }}
              selectedProductionSlotId={productionSlotId}
              onSelectProductionSlot={(sid, sDate) => {
                setProductionSlotId(sid);
                if (sDate) setProductionDate(sDate);
                setSubmitError(null);
              }}
              kgServiceIds={kgServiceIds}
              estimatedWeightKg={totalKgWeight}
              billableWeightKg={
                calc?.lines
                  .filter((l) => l.pricingUnit === "KG")
                  .reduce((s, l) => s + l.billableQty, 0) || totalKgWeight
              }
              requestedDate={productionDate}
              hasItemServices={hasItemServices}
              timezone={store.timezone}
              onAvailabilityChange={setTurnaroundAvail}
            />
          ) : null}

          {/* Ringkasan instan di Langkah 1 */}
          {calc ? (
            <div
              aria-live="polite"
              className="rounded-xl bg-[var(--sky)]/45 border border-[var(--teal)]/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-[var(--navy)]"
            >
              <div>
                <p className="font-semibold">
                  {calc.turnaroundPackage
                    ? `Paket ${calc.turnaroundPackage.displayName} (${formatRupiah(calc.turnaroundPackage.pricePerKg)}/kg)`
                    : "Layanan satuan"}
                </p>
                {calc.estimatedReadyAt ? (
                  <p className="text-xs tabular-nums">
                    Perkiraan siap di gerai:{" "}
                    <strong>
                      {formatDateTimeID(calc.estimatedReadyAt, store.timezone)}
                    </strong>
                  </p>
                ) : null}
              </div>
              <div className="sm:text-right tabular-nums">
                <span className="text-xs block">Subtotal layanan</span>
                <strong className="font-heading text-lg">
                  {formatRupiah(calc.subtotal)}
                </strong>
              </div>
            </div>
          ) : null}

          {/* Preferensi pewangi & catatan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[var(--sky)]">
            <fieldset>
              <legend className="text-sm font-semibold text-[var(--navy)] mb-2">
                Preferensi pewangi
              </legend>
              <div className="space-y-2">
                {FRAGRANCE_OPTIONS.map((opt) => (
                  <label
                    key={opt}
                    className={`flex items-center gap-3 min-h-[44px] px-3.5 rounded-lg border cursor-pointer text-sm font-medium ${
                      fragrancePreference === opt
                        ? "bg-[var(--sky)]/60 border-[var(--teal)] text-[var(--navy)]"
                        : "bg-[var(--white)] border-[var(--navy)]/20 text-[var(--navy)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="fragrance"
                      checked={fragrancePreference === opt}
                      onChange={() => setFragrancePreference(opt)}
                      className="accent-[var(--navy)]"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="book-care-notes"
                className="block text-sm font-semibold text-[var(--navy)] mb-2"
              >
                Catatan perawatan (opsional)
              </label>
              <textarea
                id="book-care-notes"
                rows={4}
                value={careNotes}
                onChange={(e) => setCareNotes(e.target.value)}
                placeholder="Contoh: Pisahkan kemeja putih, jangan pakai pemutih pada linen krem."
                className="w-full p-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
              />
            </div>
          </div>

          {submitError ? (
            <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
              {submitError}
            </p>
          ) : null}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const err = validateStep1();
                if (err) {
                  setSubmitError(err);
                  return;
                }
                goToStep(2);
              }}
              className="btn-primary w-full sm:w-auto"
            >
              Lanjut ke jadwal & serah terima
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* LANGKAH 2: SERAH TERIMA, ALAMAT & SLOT JEMPUT */}
      {step === 2 && (
        <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-8 space-y-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-heading text-xl sm:text-2xl font-bold text-[var(--navy)] focus:outline-none"
          >
            Pilih cara serah terima dan jadwal
          </h2>

          {/* Pilihan mode serah terima */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {store.allowPickupDelivery ? (
              <button
                type="button"
                onClick={() => setFulfillmentMode("PICKUP_DELIVERY")}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  fulfillmentMode === "PICKUP_DELIVERY"
                    ? "bg-[var(--sky)]/60 border-[var(--teal)]"
                    : "bg-[var(--white)] border-[var(--navy)]/20 hover:bg-[var(--beige)]/50"
                }`}
              >
                <div className="flex items-center gap-2 font-heading font-bold text-[var(--navy)]">
                  <MapPin className="w-4 h-4 text-[var(--teal)]" />
                  Jemput dan antar kembali
                </div>
                <p className="text-xs text-[var(--navy)] mt-1">
                  Kurir menjemput di alamat Anda. Alamat yang sama dipakai untuk
                  pengantaran kembali setelah selesai.
                </p>
              </button>
            ) : null}

            {store.allowSelfDropoff ? (
              <button
                type="button"
                onClick={() => setFulfillmentMode("SELF_DROPOFF")}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  fulfillmentMode === "SELF_DROPOFF"
                    ? "bg-[var(--sky)]/60 border-[var(--teal)]"
                    : "bg-[var(--white)] border-[var(--navy)]/20 hover:bg-[var(--beige)]/50"
                }`}
              >
                <div className="flex items-center gap-2 font-heading font-bold text-[var(--navy)]">
                  <Store className="w-4 h-4 text-[var(--teal)]" />
                  Saya antar dan ambil di gerai
                </div>
                <p className="text-xs text-[var(--navy)] mt-1">
                  Tanpa ongkos kirim (Rp0). Bawa cucian langsung ke gerai{" "}
                  {store.storeName}.
                </p>
              </button>
            ) : null}
          </div>

          {/* Kontak penerima */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="book-recipient"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Nama kontak / penerima
              </label>
              <input
                id="book-recipient"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Nama lengkap"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
              />
            </div>
            <div>
              <label
                htmlFor="book-phone"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Nomor telepon / WhatsApp aktif
              </label>
              <input
                id="book-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)] tabular-nums"
              />
            </div>
          </div>

          {fulfillmentMode === "SELF_DROPOFF" ? (
            <div className="rounded-xl bg-[var(--beige)] border border-[var(--navy)]/15 p-5 text-sm text-[var(--navy)] space-y-1.5">
              <p className="font-semibold">Lokasi Gerai {store.storeName}</p>
              <p>{store.address}</p>
              <p className="text-xs">
                Setelah mengirim pesanan, cukup sebutkan nomor pesanan saat
                menyerahkan cucian di gerai.
              </p>
            </div>
          ) : (
            <div className="space-y-6 pt-3 border-t border-[var(--sky)]">
              {/* Alamat tersimpan */}
              {actor && actor.addresses.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[var(--navy)]">
                    Pilih dari alamat tersimpan
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {actor.addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => applySavedAddress(addr)}
                        className={`p-3.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                          selectedAddressId === addr.id
                            ? "bg-[var(--sky)]/60 border-[var(--teal)]"
                            : "bg-[var(--beige)]/50 border-[var(--navy)]/15 hover:bg-[var(--beige)]"
                        }`}
                      >
                        <p className="font-semibold text-sm text-[var(--navy)]">
                          {addr.label}
                        </p>
                        <p className="text-[var(--navy)] mt-0.5 line-clamp-2">
                          {addr.streetAddress}, {addr.kelurahan} {addr.postalCode}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Input alamat & wilayah */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="book-zone"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Zona cakupan antar-jemput
                  </label>
                  <select
                    id="book-zone"
                    value={zoneId}
                    onChange={(e) => {
                      setZoneId(e.target.value);
                      setAreaLookupError(null);
                    }}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                  >
                    <option value="">-- Pilih zona wilayah --</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} (Jemput {formatRupiah(z.pickupFee)} · Antar{" "}
                        {formatRupiah(z.deliveryFee)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="book-street"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Alamat lengkap jalan & nomor rumah / unit
                  </label>
                  <input
                    id="book-street"
                    type="text"
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="Contoh: Jl. Kemang Selatan VIII No. 12"
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-kelurahan"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Kelurahan
                  </label>
                  <input
                    id="book-kelurahan"
                    type="text"
                    value={kelurahan}
                    onChange={(e) => setKelurahan(e.target.value)}
                    onBlur={() => void validateAreaByInput(kelurahan)}
                    placeholder="Contoh: Bangka"
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-postal"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Kode pos
                  </label>
                  <input
                    id="book-postal"
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    onBlur={() => void validateAreaByInput(postalCode)}
                    placeholder="Contoh: 12730"
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-kecamatan"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Kecamatan (opsional)
                  </label>
                  <input
                    id="book-kecamatan"
                    type="text"
                    value={kecamatan}
                    onChange={(e) => setKecamatan(e.target.value)}
                    placeholder="Contoh: Mampang Prapatan"
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-addr-notes"
                    className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                  >
                    Patokan kurir (opsional)
                  </label>
                  <input
                    id="book-addr-notes"
                    type="text"
                    value={addressNotes}
                    onChange={(e) => setAddressNotes(e.target.value)}
                    placeholder="Pagar abu-abu, bel kanan"
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                  />
                </div>
              </div>

              {areaLookupError ? (
                <div className="rounded-lg bg-[var(--beige)] border border-[var(--navy)]/25 p-4 text-sm text-[var(--navy)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>{areaLookupError}</span>
                  {store.allowSelfDropoff ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillmentMode("SELF_DROPOFF");
                        setAreaLookupError(null);
                      }}
                      className="btn-secondary text-xs shrink-0"
                    >
                      Beralih ke antar di gerai
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Pilih tanggal & slot penjemputan */}
              <div className="space-y-3 pt-4 border-t border-[var(--sky)]">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <label
                      htmlFor="book-date"
                      className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                    >
                      Tanggal penjemputan
                    </label>
                    <input
                      id="book-date"
                      type="date"
                      min={todayKey}
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className="min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)] tabular-nums"
                    />
                  </div>
                  <p className="text-xs text-[var(--navy)]">
                    Slot pengantaran kembali akan dijadwalkan gerai setelah
                    cucian siap dan muncul di detail pesanan Anda.
                  </p>
                </div>

                <div aria-live="polite">
                  {slotLoading ? (
                    <p className="text-sm text-[var(--navy)] py-2">
                      Memuat ketersediaan slot kurir...
                    </p>
                  ) : slotClosedReason ? (
                    <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
                      {slotClosedReason}
                    </p>
                  ) : slots.length === 0 ? (
                    <p className="text-sm text-[var(--navy)] bg-[var(--beige)] rounded-lg px-4 py-3">
                      Belum ada slot tersedia untuk zona dan tanggal ini. Pilih
                      tanggal lain.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {slots.map((s) => {
                        const isSelected = slotId === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={!s.isAvailable}
                            onClick={() => setSlotId(s.id)}
                            aria-pressed={isSelected}
                            className={`p-3.5 rounded-xl border text-left transition-colors ${
                              !s.isAvailable
                                ? "bg-[var(--beige)]/40 border-[var(--navy)]/10 text-[var(--navy)]/50 cursor-not-allowed"
                                : isSelected
                                  ? "bg-[var(--sky)] border-[var(--teal)] text-[var(--navy)] cursor-pointer"
                                  : "bg-[var(--white)] border-[var(--navy)]/20 text-[var(--navy)] hover:bg-[var(--beige)]/60 cursor-pointer"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-semibold text-sm tabular-nums">
                              <CalendarClock className="w-4 h-4 text-[var(--teal)]" />
                              {s.startTime} – {s.endTime}
                            </div>
                            <p className="text-xs mt-1 tabular-nums">
                              {s.isAvailable
                                ? `Tersisa ${s.remaining} dari ${s.capacity} slot`
                                : "Slot penuh / lewat batas waktu"}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {submitError ? (
            <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
              {submitError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="btn-secondary"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </button>
            <button
              type="button"
              onClick={() => {
                const err = validateStep2();
                if (err) {
                  setSubmitError(err);
                  return;
                }
                goToStep(3);
              }}
              className="btn-primary"
            >
              Periksa ringkasan
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* LANGKAH 3: RINGKASAN, METODE PEMBAYARAN & KIRIM PESANAN */}
      {step === 3 && (
        <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-8 space-y-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-heading text-xl sm:text-2xl font-bold text-[var(--navy)] focus:outline-none"
          >
            Ringkasan pesanan dan metode pembayaran
          </h2>

          {/* Rincian biaya & jadwal */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl bg-[var(--beige)] p-5 space-y-3 text-sm">
                <p className="font-heading font-bold text-base text-[var(--navy)]">
                  Rincian Layanan (Estimasi Awal)
                </p>
                {calc ? (
                  <>
                    <ul className="divide-y divide-[var(--navy)]/10">
                      {calc.lines.map((l) => (
                        <li
                          key={l.lineId}
                          className="py-2.5 flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-[var(--navy)]">
                              {l.serviceName}
                            </p>
                            <p className="text-xs text-[var(--navy)]">
                              {formatQty(l.rawQty, l.pricingUnit)}
                              {l.minimumApplied
                                ? ` (berlaku minimum ${formatQty(l.billableQty, l.pricingUnit)})`
                                : ""}{" "}
                              × {formatRupiah(l.unitPrice)}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums text-right shrink-0">
                            {formatRupiah(l.lineTotal)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-2 border-t border-[var(--navy)]/15 space-y-1.5">
                      <div className="flex justify-between">
                        <span>Subtotal layanan</span>
                        <span className="font-semibold tabular-nums">
                          {formatRupiah(calc.subtotal)}
                        </span>
                      </div>
                      {fulfillmentMode === "PICKUP_DELIVERY" ? (
                        <>
                          <div className="flex justify-between">
                            <span>Ongkos jemput ({selectedZone?.name})</span>
                            <span className="tabular-nums">
                              {formatRupiah(calc.pickupFee)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Ongkos antar kembali</span>
                            <span className="tabular-nums">
                              {formatRupiah(calc.deliveryFee)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between">
                          <span>Mode gerai (antar & ambil sendiri)</span>
                          <span className="tabular-nums">Rp0</span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[var(--navy)]/20 flex justify-between items-baseline">
                        <span className="font-heading font-bold text-base">
                          Perkiraan Total
                        </span>
                        <span className="font-heading font-bold text-2xl tabular-nums">
                          {formatRupiah(calc.total)}
                        </span>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="rounded-xl bg-[var(--sky)]/40 border border-[var(--sky)] p-5 text-sm space-y-3">
                <p className="font-semibold text-[var(--navy)]">
                  Jadwal Pengerjaan, Kurir & Perawatan
                </p>

                {/* Dua kolom terpisah: Siap di gerai vs Jadwal tiba di rumah */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg bg-[var(--white)] p-3 border border-[var(--navy)]/10">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--teal)]">
                      Perkiraan siap di gerai
                    </p>
                    <p className="font-semibold text-[var(--navy)] mt-0.5">
                      {calc?.turnaroundPackage
                        ? `${calc.turnaroundPackage.displayName} (${formatRupiah(calc.turnaroundPackage.pricePerKg)}/kg)`
                        : "Sesuai katalog satuan"}
                    </p>
                    <p className="text-xs text-[var(--navy)] tabular-nums mt-0.5">
                      {calc?.estimatedReadyAt
                        ? formatDateTimeID(calc.estimatedReadyAt, store.timezone)
                        : "Dihitung setelah diterima gerai"}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[var(--white)] p-3 border border-[var(--navy)]/10">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--teal)]">
                      Jadwal tiba di rumah (kurir)
                    </p>
                    <p className="font-semibold text-[var(--navy)] mt-0.5">
                      {fulfillmentMode === "PICKUP_DELIVERY"
                        ? "Sesuai slot pengantaran kurir"
                        : "Ambil sendiri di gerai"}
                    </p>
                    <p className="text-xs text-[var(--navy)] mt-0.5">
                      {fulfillmentMode === "PICKUP_DELIVERY"
                        ? "Slot pengantaran kembali dijadwalkan setelah cucian siap."
                        : `Diambil langsung di ${store.storeName}`}
                    </p>
                  </div>
                </div>

                <p>
                  <strong>Serah terima awal:</strong>{" "}
                  {fulfillmentMode === "PICKUP_DELIVERY"
                    ? `Jemput pada ${formatDateKeyID(slotDate)}${selectedSlot ? ` (${selectedSlot.startTime}–${selectedSlot.endTime})` : ""}`
                    : `Antar sendiri ke ${store.storeName}`}
                </p>
                {fulfillmentMode === "PICKUP_DELIVERY" ? (
                  <p>
                    <strong>Alamat:</strong> {streetAddress}
                    {kelurahan ? `, ${kelurahan}` : ""}
                    {postalCode ? ` ${postalCode}` : ""}
                  </p>
                ) : null}
                <p>
                  <strong>Pewangi:</strong> {fragrancePreference}
                </p>
                {careNotes ? (
                  <p>
                    <strong>Catatan:</strong> {careNotes}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Pilihan pembayaran & tombol kirim */}
            <div className="lg:col-span-5 space-y-4">
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-semibold text-[var(--navy)] mb-1">
                  Metode pembayaran
                </legend>

                {store.allowCash ? (
                  <label
                    className={`block p-4 rounded-xl border cursor-pointer ${
                      paymentMethod === "CASH"
                        ? "bg-[var(--sky)]/60 border-[var(--teal)]"
                        : "bg-[var(--white)] border-[var(--navy)]/20"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 font-semibold text-sm text-[var(--navy)]">
                      <input
                        type="radio"
                        name="pay-method"
                        checked={paymentMethod === "CASH"}
                        onChange={() => setPaymentMethod("CASH")}
                        className="accent-[var(--navy)]"
                      />
                      <span>Bayar di tempat (Tunai)</span>
                    </div>
                    <p className="text-xs text-[var(--navy)] mt-1.5 pl-6">
                      Setelah Anda menyetujui hasil timbang, cucian langsung
                      diproses dan dibayar tunai saat pengambilan di gerai atau
                      saat kurir mengantar.
                    </p>
                  </label>
                ) : null}

                {store.allowDigital ? (
                  <label
                    className={`block p-4 rounded-xl border ${
                      digitalConfigured ? "cursor-pointer" : "opacity-75"
                    } ${
                      paymentMethod === "DIGITAL"
                        ? "bg-[var(--sky)]/60 border-[var(--teal)]"
                        : "bg-[var(--white)] border-[var(--navy)]/20"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 font-semibold text-sm text-[var(--navy)]">
                      <input
                        type="radio"
                        name="pay-method"
                        checked={paymentMethod === "DIGITAL"}
                        onChange={() => setPaymentMethod("DIGITAL")}
                        className="accent-[var(--navy)]"
                      />
                      <span>Bayar digital (QRIS / VA / Dompet Digital)</span>
                    </div>
                    <p className="text-xs text-[var(--navy)] mt-1.5 pl-6">
                      {digitalConfigured
                        ? "Dibayar lewat halaman resmi Midtrans setelah Anda menyetujui hasil timbang. Cucian langsung masuk antrean cuci setelah dana terverifikasi."
                        : "Pembayaran digital belum diaktifkan toko saat ini. Pilih tunai atau hubungi gerai bila tetap ingin memilih opsi ini."}
                    </p>
                  </label>
                ) : null}
              </fieldset>

              {submitError ? (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#991B1B] space-y-3"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="font-medium">{submitError}</p>
                  </div>
                  {alternativeSlots.length > 0 ? (
                    <div className="space-y-2 pt-2 border-t border-[#FECACA]">
                      <p className="text-xs font-semibold text-[var(--navy)]">
                        Pilih slot pengganti dan langsung kirim pesanan:
                      </p>
                      <div className="space-y-1.5">
                        {alternativeSlots.map((alt) => (
                          <button
                            key={alt.id}
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setSlotDate(alt.slotDate);
                              setSlotId(alt.id);
                              void handleSubmitOrder(alt.id);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[var(--white)] border border-[var(--navy)]/20 text-left text-xs font-semibold text-[var(--navy)] hover:bg-[var(--sky)]/40 cursor-pointer"
                          >
                            {formatDateKeyID(alt.slotDate)} · {alt.startTime}–
                            {alt.endTime} (sisa {alt.remaining})
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Pengunjung belum login -> pertahankan draf lalu arahkan masuk/daftar */}
              {!actor ? (
                <div className="rounded-xl bg-[var(--beige)] border border-[var(--navy)]/20 p-5 space-y-3">
                  <p className="font-heading font-bold text-base text-[var(--navy)]">
                    Masuk untuk mengirim pesanan
                  </p>
                  <p className="text-sm text-[var(--navy)]">
                    Seluruh pilihan layanan, jadwal, dan alamat Anda sudah kami
                    simpan. Masuk atau daftar akun pelanggan agar Anda bisa
                    menyetujui hasil timbang dan melacak nota.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Link
                      href="/masuk?next=%2Fpesan%3Fstep%3D3"
                      className="btn-primary w-full"
                    >
                      Masuk
                    </Link>
                    <Link
                      href="/daftar?next=%2Fpesan%3Fstep%3D3"
                      className="btn-secondary w-full"
                    >
                      Daftar baru
                    </Link>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitOrder()}
                  className="btn-primary w-full"
                >
                  {submitting
                    ? "Menyimpan pesanan & mengamankan slot..."
                    : "Kirim pesanan"}
                </button>
              )}

              <button
                type="button"
                onClick={() => goToStep(2)}
                disabled={submitting}
                className="btn-secondary w-full"
              >
                <ArrowLeft className="w-4 h-4" />
                Ubah jadwal atau alamat
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
