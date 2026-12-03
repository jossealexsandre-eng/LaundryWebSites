import Link from "next/link";
import { ServiceListInteractive } from "@/components/ServiceListInteractive";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function LayananPage() {
  const [store, catalog] = await Promise.all([
    getStoreConfig(),
    getActiveCatalog(),
  ]);

  return (
    <div className="bg-[var(--white)] py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-5 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Katalog {store.storeName}
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Layanan Perawatan Cucian
          </h1>
          <p className="text-base text-[var(--navy)]">
            Pilih layanan kiloan atau satuan sesuai kebutuhan cucian Anda.
          </p>
        </div>

        <ServiceListInteractive services={catalog.services} />

        <div className="rounded-xl bg-[var(--beige)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
              Ingin menghitung perkiraan biaya terlebih dahulu?
            </h2>
            <p className="text-sm text-[var(--navy)] mt-1">
              Hitung estimasi beberapa layanan sekaligus.
            </p>
          </div>
          <Link href="/harga" className="btn-secondary shrink-0">
            Buka kalkulator harga
          </Link>
        </div>
      </div>
    </div>
  );
}
