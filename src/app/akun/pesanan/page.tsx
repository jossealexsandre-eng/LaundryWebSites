import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Plus, User } from "lucide-react";
import {
  LaundryStatusBadge,
  PaymentStatusBadge,
} from "@/components/StatusBadge";
import { getCurrentActor } from "@/lib/auth-guard";
import { getCustomerPrimaryAction } from "@/lib/domain/status";
import { formatDateTimeID, formatRupiah } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function CustomerOrdersPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/masuk?next=%2Fakun%2Fpesanan");
  }

  const [store, orders] = await Promise.all([
    getStoreConfig(),
    prisma.order.findMany({
      where: { customerId: actor.id },
      include: {
        items: true,
        trips: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const needsApproval = orders.filter(
    (o) => o.laundryStatus === "AWAITING_APPROVAL"
  );

  return (
    <div className="bg-[var(--beige)]/45 py-10 sm:py-14 min-h-[75vh]">
      <div className="max-w-[1040px] mx-auto px-5 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
              Akun Pelanggan · {actor.name}
            </p>
            <h1 className="font-heading text-2xl sm:text-4xl font-bold text-[var(--navy)] mt-0.5">
              Pesanan Saya
            </h1>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/akun/profil" className="btn-secondary text-sm">
              <User className="w-4 h-4" />
              Profil & Alamat
            </Link>
            <Link href="/pesan" className="btn-primary text-sm">
              <Plus className="w-4 h-4" />
              Pesan baru
            </Link>
          </div>
        </div>

        {/* Sorotan tagihan menunggu persetujuan */}
        {needsApproval.length > 0 ? (
          <div className="rounded-xl bg-[var(--sky)] border border-[var(--teal)] p-5 space-y-3">
            <p className="font-heading font-bold text-base text-[var(--navy)]">
              {needsApproval.length} pesanan menunggu persetujuan hasil timbang
              Anda
            </p>
            <div className="space-y-2">
              {needsApproval.map((o) => (
                <Link
                  key={o.id}
                  href={`/akun/pesanan/${o.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-[var(--white)] p-3.5 border border-[var(--navy)]/15 hover:border-[var(--teal)]"
                >
                  <div>
                    <p className="font-semibold text-sm text-[var(--navy)] tabular-nums">
                      {o.orderNumber}
                    </p>
                    <p className="text-xs text-[var(--navy)]">
                      Tagihan final:{" "}
                      <strong className="tabular-nums">
                        {formatRupiah(o.finalTotal ?? o.estimatedTotal)}
                      </strong>{" "}
                      (estimasi awal {formatRupiah(o.estimatedTotal)})
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--navy)]">
                    Tinjau & setujui
                    <ArrowRight className="w-4 h-4 text-[var(--teal)]" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {orders.length === 0 ? (
          <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-8 sm:p-12 text-center space-y-4">
            <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
              Belum ada pesanan tercatat
            </h2>
            <p className="text-sm text-[var(--navy)] max-w-md mx-auto">
              Mulai jadwalkan penjemputan pertama Anda atau antar langsung ke
              gerai {store.storeName}.
            </p>
            <Link href="/pesan" className="btn-primary">
              Jadwalkan penjemputan
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const nextAction = getCustomerPrimaryAction(order);
              const pickupTrip = order.trips.find(
                (t) => t.tripType === "PICKUP"
              );
              const deliveryTrip = order.trips.find(
                (t) => t.tripType === "DELIVERY"
              );

              return (
                <article
                  key={order.id}
                  className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/akun/pesanan/${order.id}`}
                          className="font-heading text-lg font-bold text-[var(--navy)] tabular-nums hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <LaundryStatusBadge status={order.laundryStatus} />
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </div>
                      <p className="text-xs text-[var(--navy)] mt-1 tabular-nums">
                        Dibuat {formatDateTimeID(order.createdAt, store.timezone)}{" "}
                        ·{" "}
                        {order.fulfillmentMode === "PICKUP_DELIVERY"
                          ? "Antar jemput"
                          : "Gerai"}{" "}
                        · {order.paymentMethod === "DIGITAL" ? "Digital" : "Tunai"}
                        {order.turnaroundNameSnapshot
                          ? ` · ${order.turnaroundNameSnapshot}`
                          : ""}
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-xs text-[var(--navy)]">
                        {order.finalTotal != null
                          ? "Total final"
                          : "Estimasi awal"}
                      </p>
                      <p className="font-heading text-xl font-bold text-[var(--navy)] tabular-nums">
                        {formatRupiah(order.finalTotal ?? order.estimatedTotal)}
                      </p>
                    </div>
                  </div>

                  <div className="text-sm text-[var(--navy)] flex flex-wrap gap-x-6 gap-y-1 pt-2 border-t border-[var(--sky)]/60">
                    <span>
                      <strong>Layanan:</strong>{" "}
                      {order.items.map((i) => i.serviceNameSnapshot).join(", ")}
                    </span>
                    {pickupTrip?.scheduledDate ? (
                      <span className="tabular-nums">
                        <strong>Jemput:</strong> {pickupTrip.scheduledDate} (
                        {pickupTrip.windowStart}–{pickupTrip.windowEnd})
                      </span>
                    ) : null}
                    {deliveryTrip?.scheduledDate ? (
                      <span className="tabular-nums">
                        <strong>Antar:</strong> {deliveryTrip.scheduledDate} (
                        {deliveryTrip.windowStart}–{deliveryTrip.windowEnd})
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <p className="text-xs font-medium text-[var(--navy)]">
                      {nextAction.hint}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/akun/pesanan/${order.id}`}
                        className="btn-primary text-sm min-h-[42px]"
                      >
                        {nextAction.actionType === "APPROVE_QUOTE"
                          ? "Setujui tagihan"
                          : nextAction.actionType === "PAY_DIGITAL"
                            ? "Bayar sekarang"
                            : "Lihat detail"}
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/akun/pesanan/${order.id}/nota`}
                        className="btn-secondary text-sm min-h-[42px]"
                      >
                        Nota
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
