import { Suspense } from "react";
import { BookingWizard } from "@/components/BookingWizard";
import { getCurrentActor } from "@/lib/auth-guard";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { getStoreDateKey } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function PesanPage() {
  const [store, catalog, actorSession] = await Promise.all([
    getStoreConfig(),
    getActiveCatalog(),
    getCurrentActor(),
  ]);

  const actorProfile = actorSession
    ? await prisma.user.findUnique({
        where: { id: actorSession.id },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          defaultFragrance: true,
          defaultCareNote: true,
          addresses: {
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          },
        },
      })
    : null;

  const midtrans = getMidtransConfig();
  const todayKey = getStoreDateKey(new Date(), store.timezone);

  return (
    <div className="bg-[var(--beige)]/45 py-10 sm:py-14 min-h-[75vh]">
      <div className="max-w-[960px] mx-auto px-5 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Pemesanan {store.storeName}
          </p>
          <h1 className="font-heading text-2xl sm:text-4xl font-bold text-[var(--navy)]">
            Jadwalkan Penjemputan atau Antar ke Gerai
          </h1>
          <p className="text-sm sm:text-base text-[var(--navy)]">
            Isi perkiraan cucian dan jadwal pilihan. Berat final ditetapkan
            setelah ditimbang.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="rounded-xl bg-white p-8 text-sm text-[var(--navy)]">
              Menyiapkan formulir pemesanan...
            </div>
          }
        >
          <BookingWizard
            store={{
              storeName: store.storeName,
              address: store.address,
              timezone: store.timezone,
              allowCash: store.allowCash,
              allowDigital: store.allowDigital,
              allowSelfDropoff: store.allowSelfDropoff,
              allowPickupDelivery: store.allowPickupDelivery,
            }}
            digitalConfigured={midtrans.configured}
            services={catalog.services}
            zones={catalog.zones}
            turnaroundPackages={catalog.turnaroundPackages}
            todayKey={todayKey}
            actor={actorProfile}
          />
        </Suspense>
      </div>
    </div>
  );
}
