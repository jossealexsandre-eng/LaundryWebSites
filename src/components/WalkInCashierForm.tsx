"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CatalogServiceItem } from "@/components/PriceCalculator";
import { TurnaroundSelector } from "@/components/TurnaroundSelector";
import type { TurnaroundPackageDto } from "@/lib/domain/turnaround";
import { formatQty, formatRupiah } from "@/lib/format";

interface RowState {
  key: string;
  serviceId: string;
  speedTier: "REGULAR" | "EXPRESS";
  actualQty: string;
}

export function WalkInCashierForm({
  services,
  turnaroundPackages = [],
}: {
  services: CatalogServiceItem[];
  turnaroundPackages?: TurnaroundPackageDto[];
}) {
  const router = useRouter();
  const firstSvc = services[0];
  const defaultTurnaround =
    turnaroundPackages.find((p) => p.isRecommended)?.code ||
    turnaroundPackages[0]?.code ||
    "REGULER_2D";

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "DIGITAL">("CASH");
  const [turnaroundCode, setTurnaroundCode] = useState(defaultTurnaround);
  const [productionSlotId, setProductionSlotId] = useState("");
  const [fragrancePreference, setFragrancePreference] =
    useState("Tanpa pewangi");
  const [careNotes, setCareNotes] = useState("");
  const [bagCount, setBagCount] = useState("1");
  const [approveImmediately, setApproveImmediately] = useState(true);
  const [rows, setRows] = useState<RowState[]>(() =>
    firstSvc
      ? [
          {
            key: "w-1",
            serviceId: firstSvc.id,
            speedTier: "REGULAR",
            actualQty: String(firstSvc.minimumQty),
          },
        ]
      : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { kgServiceIds, totalKgWeight, hasItemServices } = useMemo(() => {
    const kgIds: string[] = [];
    let kgSum = 0;
    let hasItem = false;
    for (const r of rows) {
      const svc = services.find((s) => s.id === r.serviceId);
      const q = Number(r.actualQty.replace(",", "."));
      if (svc?.pricingUnit === "KG") {
        kgIds.push(svc.id);
        if (Number.isFinite(q) && q > 0) kgSum += q;
      } else if (svc?.pricingUnit === "ITEM") {
        hasItem = true;
      }
    }
    return { kgServiceIds: kgIds, totalKgWeight: kgSum, hasItemServices: hasItem };
  }, [rows, services]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders/walk-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail: customerEmail.trim() || undefined,
          paymentMethod,
          turnaroundPackageCode:
            kgServiceIds.length > 0 ? turnaroundCode : undefined,
          productionSlotId:
            kgServiceIds.length > 0 && productionSlotId
              ? productionSlotId
              : undefined,
          fragrancePreference,
          careNotes: careNotes.trim() || undefined,
          bagCount: Math.max(1, Math.round(Number(bagCount || "1"))),
          approveImmediatelyInStore: approveImmediately,
          items: rows.map((r) => ({
            serviceId: r.serviceId,
            speedTier: r.speedTier,
            actualQty: Number(r.actualQty.replace(",", ".")),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan pesanan kasir.");
        return;
      }
      router.push(`/admin/pesanan/${data.order.id}`);
      router.refresh();
    } catch {
      setError("Koneksi terputus saat menyimpan pesanan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-8 space-y-6"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="wk-name"
            className="block text-sm font-semibold text-[var(--navy)] mb-1"
          >
            Nama pelanggan
          </label>
          <input
            id="wk-name"
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Nama pelanggan gerai"
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="wk-phone"
            className="block text-sm font-semibold text-[var(--navy)] mb-1"
          >
            Nomor kontak pemberitahuan
          </label>
          <input
            id="wk-phone"
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="0812xxxxxxxx"
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="wk-email"
            className="block text-sm font-semibold text-[var(--navy)] mb-1"
          >
            Email (opsional)
          </label>
          <input
            id="wk-email"
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="opsional@email.com"
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 text-sm"
          />
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-semibold text-[var(--navy)]">
          Layanan & hasil timbang langsung di gerai
        </p>
        {rows.map((r, idx) => {
          const svc = services.find((s) => s.id === r.serviceId);
          return (
            <div
              key={r.key}
              className="rounded-lg bg-[var(--beige)]/70 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold mb-1">
                  Layanan #{idx + 1}
                </label>
                <select
                  value={r.serviceId}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((x) =>
                        x.key === r.key
                          ? { ...x, serviceId: e.target.value }
                          : x
                      )
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatRupiah(s.priceAmount)}/
                      {s.pricingUnit === "KG" ? "kg" : "ptg"}, min.{" "}
                      {formatQty(s.minimumQty, s.pricingUnit)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Kecepatan
                </label>
                <select
                  value={r.speedTier}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((x) =>
                        x.key === r.key
                          ? {
                              ...x,
                              speedTier: e.target.value as
                                | "REGULAR"
                                | "EXPRESS",
                            }
                          : x
                      )
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
                >
                  <option value="REGULAR">Reguler</option>
                  {svc?.expressAvailable ? (
                    <option value="EXPRESS">Ekspres</option>
                  ) : null}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Berat/Jumlah aktual ({svc?.pricingUnit === "KG" ? "kg" : "ptg"})
                </label>
                <input
                  type="number"
                  step={svc?.pricingUnit === "KG" ? "0.01" : "1"}
                  min="0.01"
                  required
                  value={r.actualQty}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((x) =>
                        x.key === r.key ? { ...x, actualQty: e.target.value } : x
                      )
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                {rows.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) => prev.filter((x) => x.key !== r.key))
                    }
                    className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/20 bg-white cursor-pointer"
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
          onClick={() => {
            if (!firstSvc) return;
            setRows((prev) => [
              ...prev,
              {
                key: `w-${Date.now()}`,
                serviceId: firstSvc.id,
                speedTier: "REGULAR",
                actualQty: String(firstSvc.minimumQty),
              },
            ]);
          }}
          className="btn-secondary text-xs min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          Tambah baris layanan
        </button>
      </div>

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
          hasItemServices={hasItemServices}
        />
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-semibold mb-1">
            Metode bayar
          </label>
          <select
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as "CASH" | "DIGITAL")
            }
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
          >
            <option value="CASH">Bayar di tempat (Tunai)</option>
            <option value="DIGITAL">Bayar digital (Midtrans Snap)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">Pewangi</label>
          <select
            value={fragrancePreference}
            onChange={(e) => setFragrancePreference(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
          >
            <option value="Tanpa pewangi">Tanpa pewangi</option>
            <option value="Katun lembut (ringan)">Katun lembut (ringan)</option>
            <option value="Lavender segar (ringan)">
              Lavender segar (ringan)
            </option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">
            Jumlah kantong
          </label>
          <input
            type="number"
            min="1"
            max="50"
            value={bagCount}
            onChange={(e) => setBagCount(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold mb-1">
          Catatan perawatan
        </label>
        <input
          type="text"
          value={careNotes}
          onChange={(e) => setCareNotes(e.target.value)}
          placeholder="Contoh: Pisahkan kemeja putih"
          className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 text-sm"
        />
      </div>

      <label className="flex items-center gap-2.5 text-sm text-[var(--navy)] cursor-pointer">
        <input
          type="checkbox"
          checked={approveImmediately}
          onChange={(e) => setApproveImmediately(e.target.checked)}
          className="accent-[var(--navy)]"
        />
        <span>Pelanggan menyetujui hasil timbang & nominal langsung di gerai</span>
      </label>

      {error ? (
        <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={submitting} className="btn-primary">
        {submitting
          ? "Menyimpan transaksi kasir..."
          : "Buat pesanan gerai & buka layar kerja"}
      </button>
    </form>
  );
}
