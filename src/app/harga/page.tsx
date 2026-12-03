import { PriceCalculator } from "@/components/PriceCalculator";
import { PricingTable } from "@/components/PricingTable";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function HargaPage() {
  const [store, catalog] = await Promise.all([
    getStoreConfig(),
    getActiveCatalog(),
  ]);

  return (
    <div className="bg-[var(--white)] py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-5 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Tarif Resmi {store.storeName}
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Daftar Harga & Kalkulator Estimasi
          </h1>
          <p className="text-base text-[var(--navy)]">
            Tarif resmi gerai. Berat final ditetapkan setelah ditimbang dan
            disetujui.
          </p>
        </div>

        <PricingTable services={catalog.services} />

        <PriceCalculator
          services={catalog.services}
          zones={catalog.zones}
          turnaroundPackages={catalog.turnaroundPackages}
        />
      </div>
    </div>
  );
}
