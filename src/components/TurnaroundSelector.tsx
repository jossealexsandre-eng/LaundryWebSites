"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  RefreshCw,
  Zap,
} from "lucide-react";
import type {
  AlternativePackageSuggestion,
  ProductionSlotDto,
  TurnaroundAvailabilityResult,
  TurnaroundPackageDto,
} from "@/lib/domain/turnaround";
import { formatDateKeyID, formatDateTimeID, formatRupiah } from "@/lib/format";

interface TurnaroundSelectorProps {
  packages: TurnaroundPackageDto[];
  selectedCode: string;
  onSelectCode: (code: string) => void;
  selectedProductionSlotId?: string;
  onSelectProductionSlot?: (slotId: string, slotDate?: string) => void;
  kgServiceIds: string[];
  estimatedWeightKg: number;
  billableWeightKg?: number;
  requestedDate?: string;
  hasItemServices?: boolean;
  timezone?: string;
  onAvailabilityChange?: (result: TurnaroundAvailabilityResult | null) => void;
}

export function TurnaroundSelector({
  packages,
  selectedCode,
  onSelectCode,
  selectedProductionSlotId,
  onSelectProductionSlot,
  kgServiceIds,
  estimatedWeightKg,
  billableWeightKg,
  requestedDate,
  hasItemServices = false,
  timezone = "Asia/Jakarta",
  onAvailabilityChange,
}: TurnaroundSelectorProps) {
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] =
    useState<TurnaroundAvailabilityResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [pendingSwitch, setPendingSwitch] =
    useState<AlternativePackageSuggestion | null>(null);

  const dailyPackages = packages.filter((p) => p.group === "DAILY");
  const expressPackages = packages.filter((p) => p.group === "EXPRESS_HOURLY");
  const selectedPkg = packages.find((p) => p.code === selectedCode);

  const runAvailabilityCheck = async (targetCode: string) => {
    setChecking(true);
    setCheckError(null);
    setPendingSwitch(null);
    try {
      const res = await fetch("/api/public/turnaround-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageCode: targetCode,
          serviceIds: kgServiceIds,
          estimatedWeightKg: Math.max(estimatedWeightKg, 0.1),
          billableWeightKg: Math.max(
            billableWeightKg ?? estimatedWeightKg,
            0.1
          ),
          requestedDate: requestedDate || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckError(data.error || "Gagal memeriksa ketersediaan slot.");
        setAvailability(null);
        onAvailabilityChange?.(null);
        return;
      }
      const typed = data as TurnaroundAvailabilityResult;
      setAvailability(typed);
      onAvailabilityChange?.(typed);

      if (typed.available && typed.availableSlots.length > 0) {
        const stillValid = typed.availableSlots.some(
          (s) => s.id === selectedProductionSlotId
        );
        if (!stillValid && onSelectProductionSlot) {
          onSelectProductionSlot(
            typed.availableSlots[0]!.id,
            typed.availableSlots[0]!.slotDate
          );
        }
      }
    } catch {
      setCheckError("Koneksi terputus saat memeriksa slot produksi.");
    } finally {
      setChecking(false);
    }
  };

  const kgServiceKey = kgServiceIds.join(",");

  // Automatically check availability when selecting a Kilat package or when weight/date changes on Kilat
  useEffect(() => {
    if (!selectedPkg) return;
    if (selectedPkg.group === "EXPRESS_HOURLY") {
      const timer = setTimeout(() => {
        void runAvailabilityCheck(selectedPkg.code);
      }, 160);
      return () => clearTimeout(timer);
    } else {
      setAvailability(null);
      setCheckError(null);
      setPendingSwitch(null);
      onAvailabilityChange?.(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode, estimatedWeightKg, requestedDate, kgServiceKey]);

  const handleCheckOneHourSlot = () => {
    const oneHour = packages.find((p) => p.code === "KILAT_1H");
    if (oneHour && selectedCode !== oneHour.code) {
      onSelectCode(oneHour.code);
    }
    void runAvailabilityCheck("KILAT_1H");
  };

  const renderPackageRow = (pkg: TurnaroundPackageDto) => {
    const active = pkg.code === selectedCode;
    return (
      <button
        key={pkg.id}
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => {
          setPendingSwitch(null);
          onSelectCode(pkg.code);
        }}
        className={`w-full min-h-[58px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all duration-180 cursor-pointer ${
          active
            ? "bg-[var(--sky)]/70 border-[var(--teal)] shadow-xs"
            : pkg.isRecommended
              ? "bg-[var(--white)] border-[var(--teal)]/45 hover:bg-[var(--beige)]/70"
              : "bg-[var(--white)] border-[var(--navy)]/15 hover:bg-[var(--beige)]/60"
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
              active
                ? "bg-[var(--navy)] border-[var(--navy)] text-white"
                : "border-[var(--navy)]/35 bg-[var(--white)]"
            }`}
          >
            {active ? <Check className="w-3 h-3 stroke-[3]" /> : null}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading font-semibold text-sm sm:text-base text-[var(--navy)]">
                {pkg.name} · {pkg.durationLabel}
              </span>
              {pkg.isRecommended ? (
                <span className="px-2 py-0.5 rounded bg-[var(--navy)] text-[var(--white)] text-[11px] font-semibold">
                  Rekomendasi
                </span>
              ) : null}
            </div>
            {pkg.group === "EXPRESS_HOURLY" ? (
              <p className="text-xs text-[var(--navy)] mt-0.5 tabular-nums">
                {pkg.maxWeightKg != null
                  ? `Maks. ${pkg.maxWeightKg.toFixed(0)} kg`
                  : "Tanpa batas berat"}
                {pkg.lastOrderTime ? ` · Batas pesan ${pkg.lastOrderTime}` : ""}
              </p>
            ) : null}
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="font-heading font-bold text-sm sm:text-base text-[var(--navy)] tabular-nums">
            {formatRupiah(pkg.pricePerKg)}
          </span>
          <span className="text-xs text-[var(--navy)]">/kg</span>
        </div>
      </button>
    );
  };

  if (kgServiceIds.length === 0) {
    return hasItemServices ? (
      <div className="rounded-xl bg-[var(--beige)]/70 border border-[var(--navy)]/12 p-4 text-xs sm:text-sm text-[var(--navy)]">
        Layanan per potong (seperti Bed Cover atau Jas) menggunakan tarif dan
        durasi katalognya sendiri. Tambahkan layanan kiloan bila ingin memilih
        paket waktu pengerjaan per kg.
      </div>
    ) : null;
  }

  return (
    <div className="rounded-xl bg-[var(--beige)]/55 border border-[var(--navy)]/15 p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-lg sm:text-xl font-bold text-[var(--navy)]">
            Kapan cucian ingin siap?
          </h3>
          <p className="text-xs sm:text-sm text-[var(--navy)] mt-0.5">
            Tarif penuh per kg untuk layanan kiloan.
            {hasItemServices ? " Layanan per potong memakai tarif katalog." : ""}
          </p>
        </div>
      </div>

      {/* PAKET HARIAN */}
      <div role="radiogroup" aria-label="Paket Harian" className="space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--teal)] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          PAKET HARIAN
        </p>
        <div className="space-y-2">{dailyPackages.map(renderPackageRow)}</div>
      </div>

      {/* PAKET KILAT + Tombol Cek slot 1 jam */}
      <div role="radiogroup" aria-label="Paket Kilat" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--teal)] flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" />
            PAKET KILAT
          </p>
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckOneHourSlot}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[var(--white)] border border-[var(--teal)] text-xs font-semibold text-[var(--navy)] hover:bg-[var(--sky)]/50 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[var(--teal)] ${checking ? "animate-spin" : ""}`}
            />
            {checking ? "Memeriksa slot..." : "Cek slot 1 jam"}
          </button>
        </div>
        <div className="space-y-2">{expressPackages.map(renderPackageRow)}</div>
      </div>

      {/* PANEL HASIL CEK KETERSEDIAAN SLOT KILAT */}
      <div aria-live="polite">
        {checkError ? (
          <p className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-xs sm:text-sm font-medium text-[#991B1B]">
            {checkError}
          </p>
        ) : null}

        {availability && availability.available ? (
          <div className="rounded-xl bg-[var(--white)] border border-[var(--teal)] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <p className="text-sm font-semibold text-[var(--navy)]">
                Slot produksi {availability.displayName} tersedia (
                {formatDateKeyID(availability.requestedDate)})
              </p>
              {availability.estimatedReadyAt ? (
                <span className="text-xs font-semibold text-[var(--teal)] tabular-nums">
                  Perkiraan siap di gerai:{" "}
                  {formatDateTimeID(availability.estimatedReadyAt, timezone)}
                </span>
              ) : null}
            </div>

            {availability.availableSlots.length > 0 && onSelectProductionSlot ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {availability.availableSlots.slice(0, 6).map((slot: ProductionSlotDto) => {
                  const chosen = slot.id === selectedProductionSlotId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() =>
                        onSelectProductionSlot(slot.id, slot.slotDate)
                      }
                      className={`min-h-[46px] px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                        chosen
                          ? "bg-[var(--sky)] border-[var(--teal)] font-semibold text-[var(--navy)]"
                          : "bg-[var(--beige)]/50 border-[var(--navy)]/15 text-[var(--navy)] hover:bg-[var(--beige)]"
                      }`}
                    >
                      <span className="block font-semibold tabular-nums">
                        Mulai {slot.startTime} → Siap {slot.endTime}
                      </span>
                      <span className="tabular-nums">
                        Sisa {slot.remaining} dari {slot.quota} kuota
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {availability && !availability.available ? (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-4 text-sm">
            <div className="flex items-start gap-2.5 text-[#991B1B]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {availability.displayName} belum tersedia pada waktu ini
                </p>
                <p className="text-xs sm:text-sm mt-0.5">{availability.reason}</p>
              </div>
            </div>

            {/* Opsi 1: Slot berikutnya untuk paket yang sama */}
            {availability.nextSlots.length > 0 && onSelectProductionSlot ? (
              <div className="rounded-lg bg-[var(--white)] border border-[var(--navy)]/15 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[var(--navy)]">
                  Tetap pakai {availability.displayName} di slot produksi
                  berikutnya:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availability.nextSlots.slice(0, 4).map((ns) => {
                    const chosen = ns.id === selectedProductionSlotId;
                    return (
                      <button
                        key={ns.id}
                        type="button"
                        onClick={() => onSelectProductionSlot(ns.id, ns.slotDate)}
                        className={`min-h-[44px] px-3 py-2 rounded-lg border text-left text-xs cursor-pointer ${
                          chosen
                            ? "bg-[var(--sky)] border-[var(--teal)] font-semibold text-[var(--navy)]"
                            : "bg-[var(--beige)]/60 border-[var(--navy)]/15 text-[var(--navy)]"
                        }`}
                      >
                        <span className="block font-semibold">
                          {formatDateKeyID(ns.slotDate)}
                        </span>
                        <span className="tabular-nums">
                          {ns.startTime} → Siap {ns.endTime} (sisa {ns.remaining})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Opsi 2: Paket lain beserta harganya — WAJIB persetujuan pelanggan sebelum mengganti paket */}
            {availability.alternativePackages.length > 0 ? (
              <div className="rounded-lg bg-[var(--white)] border border-[var(--navy)]/15 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--navy)]">
                  Atau pilih paket lain beserta estimasi biayanya (paket hanya
                  diganti setelah Anda menyetujui):
                </p>
                <div className="space-y-2">
                  {availability.alternativePackages.map((alt) => (
                    <div
                      key={alt.code}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--beige)]/60 border border-[var(--navy)]/10 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--navy)]">
                          {alt.displayName} ·{" "}
                          <span className="tabular-nums">
                            {formatRupiah(alt.pricePerKg)}/kg
                          </span>
                        </p>
                        <p className="text-[var(--navy)] tabular-nums">
                          Perkiraan subtotal layanan:{" "}
                          <strong>{formatRupiah(alt.estimatedSubtotal)}</strong>{" "}
                          · Siap{" "}
                          {formatDateTimeID(alt.estimatedReadyAt, timezone)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingSwitch(alt)}
                        className="btn-secondary text-xs min-h-[38px] px-3 shrink-0"
                      >
                        Pilih paket ini
                      </button>
                    </div>
                  ))}
                </div>

                {/* Konfirmasi eksplisit persetujuan ganti paket */}
                {pendingSwitch ? (
                  <div className="rounded-lg bg-[var(--sky)]/60 border border-[var(--teal)] p-3.5 space-y-2.5 text-xs text-[var(--navy)]">
                    <p className="font-semibold">
                      Konfirmasi pergantian paket ke {pendingSwitch.displayName}?
                    </p>
                    <p className="tabular-nums">
                      Tarif akan berubah menjadi{" "}
                      <strong>{formatRupiah(pendingSwitch.pricePerKg)}/kg</strong>{" "}
                      (perkiraan subtotal layanan{" "}
                      <strong>
                        {formatRupiah(pendingSwitch.estimatedSubtotal)}
                      </strong>
                      ).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCode(pendingSwitch.code);
                          if (pendingSwitch.firstSlotId && onSelectProductionSlot) {
                            onSelectProductionSlot(pendingSwitch.firstSlotId);
                          }
                          setPendingSwitch(null);
                        }}
                        className="btn-primary text-xs min-h-[38px] px-3.5"
                      >
                        Ya, saya setuju ganti paket
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingSwitch(null)}
                        className="btn-secondary text-xs min-h-[38px] px-3"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
