import { AreaChecker } from "@/components/AreaChecker";
import { formatRupiah } from "@/lib/format";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AreaPage() {
  const [store, catalog] = await Promise.all([
    getStoreConfig(),
    getActiveCatalog(),
  ]);

  return (
    <div className="bg-[var(--white)] py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-5 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Jangkauan Kurir {store.storeName}
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Cek Area Antar Jemput
          </h1>
          <p className="text-base text-[var(--navy)]">
            Cek cakupan kelurahan atau kode pos, ongkir, dan slot jemput
            terdekat.
          </p>
        </div>

        <AreaChecker />

        <div className="space-y-4">
          <h2 className="font-heading text-2xl font-bold text-[var(--navy)]">
            Wilayah Cakupan Aktif
          </h2>
          {catalog.zones.length === 0 ? (
            <p className="text-sm text-[var(--navy)]">
              Belum ada zona antar-jemput aktif. Anda tetap dapat mengantar
              langsung ke gerai.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {catalog.zones.map((z) => (
                <div
                  key={z.id}
                  className="rounded-xl border border-[var(--sky)] bg-[var(--beige)]/50 p-5 space-y-3"
                >
                  <h3 className="font-heading font-bold text-lg text-[var(--navy)]">
                    {z.name}
                  </h3>
                  <div className="text-sm text-[var(--navy)] space-y-1">
                    <p>
                      <strong>Kelurahan:</strong> {z.kelurahanList}
                    </p>
                    <p className="tabular-nums">
                      <strong>Kode pos:</strong> {z.postalCodes}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[var(--navy)]/10 flex justify-between text-sm font-semibold tabular-nums text-[var(--navy)]">
                    <span>Jemput {formatRupiah(z.pickupFee)}</span>
                    <span>Antar {formatRupiah(z.deliveryFee)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
