import { AdminSettingsClient } from "@/components/AdminSettingsClient";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { ensureDefaultTurnaroundPackages } from "@/lib/domain/turnaround";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const [store, services, zones, turnaroundPackages] = await Promise.all([
    getStoreConfig(),
    prisma.laundryService.findMany({
      orderBy: [{ archivedAt: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.serviceZone.findMany({
      orderBy: { name: "asc" },
      include: {
        slotTemplates: {
          orderBy: [{ tripType: "asc" }, { startTime: "asc" }],
        },
      },
    }),
    ensureDefaultTurnaroundPackages(),
  ]);

  const midtrans = getMidtransConfig();

  return (
    <div className="max-w-[1100px] mx-auto px-5 py-8 space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
          Konfigurasi Instalasi Usaha
        </p>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
          Pengaturan Toko {store.storeName}
        </h1>
        <p className="text-sm text-[var(--navy)] mt-1">
          Ubah identitas usaha, foto, kontak, jam operasional, layanan, harga,
          zona ongkir, dan kapasitas slot kapan saja.
        </p>
      </div>

      <AdminSettingsClient
        initial={{
          store: {
            storeName: store.storeName,
            tagline: store.tagline,
            logoUrl: store.logoUrl,
            heroImage1Url: store.heroImage1Url,
            heroImage2Url: store.heroImage2Url,
            heroImage3Url: store.heroImage3Url,
            address: store.address,
            phone: store.phone,
            whatsappNumber: store.whatsappNumber,
            email: store.email,
            timezone: store.timezone,
            allowCash: store.allowCash,
            allowDigital: store.allowDigital,
            allowSelfDropoff: store.allowSelfDropoff,
            allowPickupDelivery: store.allowPickupDelivery,
            operatingHours: store.operatingHours,
            holidays: store.holidays.map((h) => ({
              id: h.id,
              holidayDate: h.holidayDate,
              reason: h.reason,
            })),
          },
          services: services.map((s) => ({
            ...s,
            minimumQty: Number(s.minimumQty),
            archivedAt: s.archivedAt?.toISOString() ?? null,
          })),
          zones,
          turnaroundPackages,
          midtrans: {
            configured: midtrans.configured,
            environment: midtrans.environment,
          },
        }}
      />
    </div>
  );
}
