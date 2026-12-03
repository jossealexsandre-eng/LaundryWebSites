"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Plus, Trash2 } from "lucide-react";
import { TurnaroundSelector } from "@/components/TurnaroundSelector";
import type { TurnaroundPackageDto } from "@/lib/domain/turnaround";
import { saveBookingDraft } from "@/lib/draft-storage";
import { formatDateTimeID, formatQty, formatRupiah } from "@/lib/format";

export interface CatalogServiceItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  pricingUnit: "KG" | "ITEM";
  priceAmount: number;
  minimumQty: number;
  estimatedHours: number;
  expressAvailable: boolean;
  expressPriceAmount: number | null;
  expressHours: number | null;
}

export interface CatalogZoneItem {
  id: string;
  name: string;
  pickupFee: number;
  deliveryFee: number;
}

interface CalcRow {
  rowKey: string;
  serviceId: string;
  speedTier: "REGULAR" | "EXPRESS";
  qty: string;
}

interface ServerCalcResponse {
  lines: Array<{
    lineId: string;
    serviceName: string;
    pricingUnit: "KG" | "ITEM";
    rawQty: number;
    billableQty: number;
    minimumQty: number;
    minimumApplied: boolean;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  pickupFee: number;
  deliveryFee: number;
  total: number;
  turnaroundPackage: TurnaroundPackageDto | null;
  estimatedReadyAt: string | null;
  timezone: string;
}

export function PriceCalculator({
  services,
  zones,
  turnaroundPackages = [],
}: {
  services: CatalogServiceItem[];
  zones: CatalogZoneItem[];
  turnaroundPackages?: TurnaroundPackageDto[];
}) {
  const router = useRouter();
  const firstService = services[0];
  const firstZone = zones[0];
  const defaultTurnaround =
    turnaroundPackages.find((p) => p.isRecommended)?.code ||
    turnaroundPackages[0]?.code ||
    "REGULER_2D";

  const [rows, setRows] = useState<CalcRow[]>(() =>
    firstService
      ? [
          {
            rowKey: "row-1",
            serviceId: firstService.id,
            speedTier: "REGULAR",
            qty: firstService.pricingUnit === "KG" ? "2.40" : "1",
          },
        ]
      : []
  );
  const [turnaroundCode, setTurnaroundCode] =
    useState<string>(defaultTurnaround);
  const [productionSlotId, setProductionSlotId] = useState<string>("");
  const [fulfillmentMode, setFulfillmentMode] = useState<
    "PICKUP_DELIVERY" | "SELF_DROPOFF"
  >("PICKUP_DELIVERY");
  const [zoneId, setZoneId] = useState<string>(firstZone?.id || "");
  const [calcResult, setCalcResult] = useState<ServerCalcResponse | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  const { kgServiceIds, totalKgWeight, hasItemServices } = useMemo(() => {
    const kgIds: string[] = [];
    let kgSum = 0;
    let hasItem = false;
    for (const r of rows) {
      const svc = services.find((s) => s.id === r.serviceId);
      const q = Number(r.qty.replace(",", "."));
      if (svc?.pricingUnit === "KG") {
        kgIds.push(svc.id);
        if (Number.isFinite(q) && q > 0) kgSum += q;
      } else if (svc?.pricingUnit === "ITEM") {
        hasItem = true;
      }
    }
    return {
      kgServiceIds: kgIds,
      totalKgWeight: kgSum,
      hasItemServices: hasItem,
    };
  }, [rows, services]);

  useEffect(() => {
    if (!rows.length) return;
    const validItems = rows
      .map((r) => ({
        serviceId: r.serviceId,
        speedTier: r.speedTier,
        qty: Number(r.qty.replace(",", ".")),
      }))
      .filter((i) => i.serviceId && Number.isFinite(i.qty) && i.qty > 0);

    if (!validItems.length) {
      setCalcResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCalculating(true);
      setCalcError(null);
      try {
        const res = await fetch("/api/public/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fulfillmentMode,
            zoneId: fulfillmentMode === "PICKUP_DELIVERY" ? zoneId : null,
            turnaroundPackageCode:
              kgServiceIds.length > 0 ? turnaroundCode : null,
            items: validItems,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          setCalcError(data.error || "Gagal menghitung estimasi.");
        } else {
          setCalcResult(data as ServerCalcResponse);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setCalcError("Gagal terhubung ke server kalkulator.");
        }
      } finally {
        setCalculating(false);
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [rows, fulfillmentMode, zoneId, turnaroundCode, kgServiceIds.length]);

  const addRow = () => {
    if (!firstService) return;
    setRows((prev) => [
      ...prev,
      {
        rowKey: `row-${Date.now()}`,
        serviceId: firstService.id,
        speedTier: "REGULAR",
        qty: firstService.pricingUnit === "KG" ? "2.00" : "1",
      },
    ]);
  };

  const updateRow = (rowKey: string, patch: Partial<CalcRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r))
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) =>
      prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev
    );
  };

  const handleProceedToBooking = () => {
    const validItems = rows
      .map((r) => ({
        serviceId: r.serviceId,
        speedTier: r.speedTier,
        estimatedQty: Number(r.qty.replace(",", ".")),
      }))
      .filter(
        (i) => i.serviceId && Number.isFinite(i.estimatedQty) && i.estimatedQty > 0
      );

    if (!validItems.length) return;

    saveBookingDraft({
      fulfillmentMode,
      zoneId: fulfillmentMode === "PICKUP_DELIVERY" ? zoneId : undefined,
      turnaroundPackageCode:
        kgServiceIds.length > 0 ? turnaroundCode : undefined,
      productionSlotId: productionSlotId || undefined,
      items: validItems,
    });
    router.push("/pesan?from=kalkulator");
  };

  if (!services.length) {
    return (
      <div className="rounded-xl border border-[var(--sky)] bg-[var(--beige)] p-6 text-sm text-[var(--navy)]">
        Belum ada layanan aktif pada katalog toko.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--navy)]/10 bg-[var(--white)] p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 border-b border-[var(--navy)]/10">
        <div>
          <h3 className="font-heading text-xl sm:text-2xl font-bold text-[var(--navy)]">
            Kalkulator Estimasi Biaya & Waktu Pengerjaan
          </h3>
          <p className="text-sm text-[var(--navy)]/80 mt-1">
            Estimasi berdasarkan paket waktu dan berat cucian.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
        {/* Form input baris + Pilih Waktu Pengerjaan */}
        <div className="lg:col-span-7 space-y-5">
          {/* Pilihan mode serah terima */}
          <fieldset>
            <legend className="text-sm font-semibold text-[var(--navy)] mb-2">
              Mode serah terima
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFulfillmentMode("PICKUP_DELIVERY")}
                className={`min-h-[44px] px-4 py-2.5 rounded-lg border text-left text-sm font-semibold transition-colors cursor-pointer ${
                  fulfillmentMode === "PICKUP_DELIVERY"
                    ? "bg-[var(--sky)] border-[var(--teal)] text-[var(--navy)]"
                    : "bg-[var(--white)] border-[var(--navy)]/20 text-[var(--navy)] hover:bg-[var(--beige)]"
                }`}
              >
                Jemput dan antar kembali
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentMode("SELF_DROPOFF")}
                className={`min-h-[44px] px-4 py-2.5 rounded-lg border text-left text-sm font-semibold transition-colors cursor-pointer ${
                  fulfillmentMode === "SELF_DROPOFF"
                    ? "bg-[var(--sky)] border-[var(--teal)] text-[var(--navy)]"
                    : "bg-[var(--white)] border-[var(--navy)]/20 text-[var(--navy)] hover:bg-[var(--beige)]"
                }`}
              >
                Antar & ambil di gerai (Rp0 ongkir)
              </button>
            </div>
          </fieldset>

          {fulfillmentMode === "PICKUP_DELIVERY" && zones.length > 0 ? (
            <div>
              <label
                htmlFor="calc-zone"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Wilayah antar jemput
              </label>
              <select
                id="calc-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/20 bg-[var(--white)] text-[var(--navy)]"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} (Jemput {formatRupiah(z.pickupFee)}, Antar{" "}
                    {formatRupiah(z.deliveryFee)})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-3">
            <p className="text-sm font-semibold text-[var(--navy)]">
              Rincian layanan
            </p>
            {rows.map((row, idx) => {
              const svc = services.find((s) => s.id === row.serviceId);
              const isItem = svc?.pricingUnit === "ITEM";
              return (
                <div
                  key={row.rowKey}
                  className="p-4 rounded-lg bg-[var(--beige)]/70 border border-[var(--navy)]/12 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className={isItem ? "sm:col-span-5" : "sm:col-span-8"}>
                    <label
                      htmlFor={`calc-svc-${row.rowKey}`}
                      className="block text-xs font-semibold text-[var(--navy)] mb-1"
                    >
                      Layanan #{idx + 1}
                    </label>
                    <select
                      id={`calc-svc-${row.rowKey}`}
                      value={row.serviceId}
                      onChange={(e) => {
                        const nextSvc = services.find(
                          (s) => s.id === e.target.value
                        );
                        updateRow(row.rowKey, {
                          serviceId: e.target.value,
                          speedTier: "REGULAR",
                          qty:
                            nextSvc?.pricingUnit === "KG"
                              ? String(nextSvc.minimumQty)
                              : "1",
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (
                          {s.pricingUnit === "KG"
                            ? `Kiloan · min. ${s.minimumQty} kg`
                            : `${formatRupiah(s.priceAmount)}/potong`}
                          )
                        </option>
                      ))}
                    </select>
                  </div>

                  {isItem ? (
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`calc-speed-${row.rowKey}`}
                        className="block text-xs font-semibold text-[var(--navy)] mb-1"
                      >
                        Durasi satuan
                      </label>
                      <select
                        id={`calc-speed-${row.rowKey}`}
                        value={row.speedTier}
                        onChange={(e) =>
                          updateRow(row.rowKey, {
                            speedTier: e.target.value as "REGULAR" | "EXPRESS",
                          })
                        }
                        className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)]"
                      >
                        <option value="REGULAR">
                          Reguler ({svc?.estimatedHours ?? 72}j)
                        </option>
                        {svc?.expressAvailable && svc.expressPriceAmount ? (
                          <option value="EXPRESS">
                            Ekspres ({svc.expressHours ?? 36}j)
                          </option>
                        ) : null}
                      </select>
                    </div>
                  ) : null}

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`calc-qty-${row.rowKey}`}
                      className="block text-xs font-semibold text-[var(--navy)] mb-1"
                    >
                      Perkiraan ({svc?.pricingUnit === "KG" ? "kg" : "potong"})
                    </label>
                    <input
                      id={`calc-qty-${row.rowKey}`}
                      type="number"
                      step={svc?.pricingUnit === "KG" ? "0.1" : "1"}
                      min={svc?.pricingUnit === "KG" ? "0.1" : "1"}
                      value={row.qty}
                      onChange={(e) =>
                        updateRow(row.rowKey, { qty: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-sm text-[var(--navy)] tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    {rows.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeRow(row.rowKey)}
                        aria-label={`Hapus baris layanan ${idx + 1}`}
                        className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/20 bg-[var(--white)] text-[var(--navy)] hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-[var(--teal)] text-sm font-semibold text-[var(--navy)] hover:bg-[var(--sky)]/40 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[var(--teal)]" />
              Tambah layanan lain
            </button>
          </div>

          {/* PILIH WAKTU PENGERJAAN — tampil begitu ada layanan kiloan */}
          {turnaroundPackages.length > 0 ? (
            <TurnaroundSelector
              packages={turnaroundPackages}
              selectedCode={turnaroundCode}
              onSelectCode={(code) => {
                setTurnaroundCode(code);
                setProductionSlotId("");
              }}
              selectedProductionSlotId={productionSlotId}
              onSelectProductionSlot={(sid) => setProductionSlotId(sid)}
              kgServiceIds={kgServiceIds}
              estimatedWeightKg={totalKgWeight}
              billableWeightKg={
                calcResult?.lines
                  .filter((l) => l.pricingUnit === "KG")
                  .reduce((s, l) => s + l.billableQty, 0) || totalKgWeight
              }
              hasItemServices={hasItemServices}
              timezone={calcResult?.timezone || "Asia/Jakarta"}
            />
          ) : null}
        </div>

        {/* Ringkasan estimasi + Perkiraan siap */}
        <div className="lg:col-span-5">
          <div
            className="rounded-xl bg-[var(--beige)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4 lg:sticky lg:top-24"
            aria-live="polite"
          >
            <div className="flex items-center justify-between">
              <p className="font-heading font-bold text-lg text-[var(--navy)]">
                Ringkasan Estimasi
              </p>
              <span className="text-xs font-semibold px-2.5 py-1 rounded bg-[var(--white)] text-[var(--navy)] border border-[var(--navy)]/15">
                Estimasi awal
              </span>
            </div>

            {calcResult?.turnaroundPackage ? (
              <div className="rounded-lg bg-[var(--sky)]/55 border border-[var(--teal)]/40 px-3.5 py-2.5 text-xs text-[var(--navy)] space-y-1">
                <div className="flex items-center justify-between font-semibold">
                  <span>Waktu pengerjaan</span>
                  <span>{calcResult.turnaroundPackage.displayName}</span>
                </div>
                {calcResult.estimatedReadyAt ? (
                  <p className="flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[var(--teal)] shrink-0" />
                    Perkiraan siap di gerai:{" "}
                    <strong>
                      {formatDateTimeID(
                        calcResult.estimatedReadyAt,
                        calcResult.timezone
                      )}
                    </strong>
                  </p>
                ) : null}
              </div>
            ) : null}

            {calcError ? (
              <p className="text-sm text-[#991B1B]">{calcError}</p>
            ) : null}

            {calcResult ? (
              <div className="space-y-3 text-sm">
                <ul className="space-y-2.5 pb-3 border-b border-[var(--navy)]/12">
                  {calcResult.lines.map((l) => (
                    <li
                      key={l.lineId}
                      className="flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-[var(--navy)]">
                          {l.serviceName}
                        </p>
                        <p className="text-xs text-[var(--navy)]">
                          {formatQty(l.rawQty, l.pricingUnit)}
                          {l.minimumApplied
                            ? ` → minimum ${formatQty(l.billableQty, l.pricingUnit)}`
                            : ""}{" "}
                          × {formatRupiah(l.unitPrice)}
                        </p>
                      </div>
                      <span className="font-semibold text-[var(--navy)] tabular-nums text-right shrink-0">
                        {formatRupiah(l.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span>Subtotal layanan</span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(calcResult.subtotal)}
                    </span>
                  </div>
                  {fulfillmentMode === "PICKUP_DELIVERY" ? (
                    <>
                      <div className="flex justify-between">
                        <span>Ongkos jemput</span>
                        <span className="tabular-nums">
                          {formatRupiah(calcResult.pickupFee)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Ongkos antar</span>
                        <span className="tabular-nums">
                          {formatRupiah(calcResult.deliveryFee)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span>Ongkos antar-jemput (gerai)</span>
                      <span className="tabular-nums">Rp0</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--navy)]/20 flex items-baseline justify-between">
                  <span className="font-heading font-bold text-base text-[var(--navy)]">
                    Perkiraan total
                  </span>
                  <span className="font-heading font-bold text-2xl text-[var(--navy)] tabular-nums">
                    {calculating ? "..." : formatRupiah(calcResult.total)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--navy)]">
                Masukkan perkiraan berat atau jumlah potong untuk melihat
                estimasi.
              </p>
            )}

            <button
              type="button"
              onClick={handleProceedToBooking}
              disabled={!calcResult || calculating}
              className="btn-primary w-full"
            >
              Lanjutkan ke formulir pesanan
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
