import type { CatalogServiceItem } from "@/components/PriceCalculator";
import { formatQty, formatRupiah } from "@/lib/format";

export function PricingTable({ services }: { services: CatalogServiceItem[] }) {
  if (!services.length) {
    return (
      <p className="text-sm text-[var(--navy)]">
        Belum ada daftar tarif aktif saat ini.
      </p>
    );
  }

  return (
    <div>
      {/* Tampilan daftar responsif ponsel tanpa geser samping */}
      <div className="md:hidden divide-y divide-[var(--sky)] border-y border-[var(--sky)]">
        {services.map((s) => (
          <div key={s.id} className="py-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-heading font-bold text-base text-[var(--navy)]">
                {s.name}
              </p>
              <p className="font-heading font-bold text-base text-[var(--navy)] tabular-nums text-right">
                {formatRupiah(s.priceAmount)}
                <span className="text-xs font-normal">
                  /{s.pricingUnit === "KG" ? "kg" : "potong"}
                </span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-[var(--navy)]">
              <div>
                Satuan:{" "}
                <strong>{s.pricingUnit === "KG" ? "Kiloan (kg)" : "Satuan (potong)"}</strong>
              </div>
              <div className="text-right tabular-nums">
                Minimum: <strong>{formatQty(s.minimumQty, s.pricingUnit)}</strong>
              </div>
              <div>
                Estimasi: <strong>{s.estimatedHours} jam</strong>
              </div>
              <div className="text-right tabular-nums">
                Ekspres:{" "}
                <strong>
                  {s.expressAvailable && s.expressPriceAmount
                    ? `${formatRupiah(s.expressPriceAmount)} (${s.expressHours ?? 24}j)`
                    : "Tidak tersedia"}
                </strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabel desktop dengan nominal rata kanan dan angka tabular */}
      <div className="hidden md:block border border-[var(--navy)]/10 rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[var(--beige)]/80 text-xs font-semibold uppercase tracking-wider text-[var(--navy)] border-b border-[var(--navy)]/10">
              <th className="py-4 px-6">Layanan</th>
              <th className="py-4 px-4">Satuan</th>
              <th className="py-4 px-4 text-right">Minimum</th>
              <th className="py-4 px-4 text-right">Durasi Reguler</th>
              <th className="py-4 px-4 text-right">Tarif Reguler</th>
              <th className="py-4 px-6 text-right">Tarif Ekspres</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--navy)]/8 bg-[var(--white)] text-sm">
            {services.map((s) => (
              <tr key={s.id} className="hover:bg-[var(--beige)]/35 transition-colors">
                <td className="py-4 px-6">
                  <p className="font-semibold text-[var(--navy)]">{s.name}</p>
                  <p className="text-xs text-[var(--navy)]/75 mt-0.5 line-clamp-1">
                    {s.description}
                  </p>
                </td>
                <td className="py-4 px-4 text-[var(--navy)]">
                  {s.pricingUnit === "KG" ? "Kiloan (kg)" : "Satuan (potong)"}
                </td>
                <td className="py-4 px-4 text-right tabular-nums text-[var(--navy)]">
                  {formatQty(s.minimumQty, s.pricingUnit)}
                </td>
                <td className="py-4 px-4 text-right tabular-nums text-[var(--navy)]">
                  {s.estimatedHours} jam
                </td>
                <td className="py-4 px-4 text-right font-semibold tabular-nums text-[var(--navy)]">
                  {formatRupiah(s.priceAmount)}
                </td>
                <td className="py-4 px-6 text-right tabular-nums text-[var(--navy)]">
                  {s.expressAvailable && s.expressPriceAmount ? (
                    <span className="font-semibold">
                      {formatRupiah(s.expressPriceAmount)}{" "}
                      <span className="text-xs font-normal">
                        ({s.expressHours ?? 24} jam)
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--navy)]/55">
                      Reguler saja
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
