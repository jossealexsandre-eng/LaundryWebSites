import { WalkInCashierForm } from "@/components/WalkInCashierForm";
import { getActiveCatalog } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AdminKasirPage() {
  const catalog = await getActiveCatalog();

  return (
    <div className="max-w-[960px] mx-auto px-5 py-8 space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
          Kasir Pelanggan Datang Langsung
        </p>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
          Catat Pesanan di Gerai
        </h1>
        <p className="text-sm text-[var(--navy)] mt-1">
          Pesanan langsung dimulai pada tahap Diterima di gerai tanpa mewajibkan
          pelanggan membuat akun terlebih dahulu.
        </p>
      </div>

      <WalkInCashierForm
        services={catalog.services}
        turnaroundPackages={catalog.turnaroundPackages}
      />
    </div>
  );
}
