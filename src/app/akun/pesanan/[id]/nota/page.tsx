import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { getCurrentActor } from "@/lib/auth-guard";
import { decryptTrackingToken } from "@/lib/crypto";
import {
  LAUNDRY_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/status";
import { formatDateTimeID, formatQty, formatRupiah } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function OrderReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getCurrentActor();
  const { id } = await params;

  if (!actor) {
    redirect(`/masuk?next=${encodeURIComponent(`/akun/pesanan/${id}/nota`)}`);
  }

  const [store, order] = await Promise.all([
    getStoreConfig(),
    prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        trips: true,
        cashReceipt: true,
        paymentAttempts: { where: { status: "PAID" }, take: 1 },
      },
    }),
  ]);

  if (!order) notFound();
  if (actor.role !== "ADMIN" && order.customerId !== actor.id) {
    redirect("/akun/pesanan");
  }

  const trackingToken = decryptTrackingToken(order.trackingTokenEnc);
  const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");

  return (
    <div className="bg-[var(--white)] py-8 sm:py-12 min-h-[75vh]">
      <div className="max-w-[680px] mx-auto px-5 space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            href={
              actor.role === "ADMIN"
                ? `/admin/pesanan/${order.id}`
                : `/akun/pesanan/${order.id}`
            }
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--navy)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke detail pesanan
          </Link>
          <PrintButton label="Cetak nota" />
        </div>

        {/* Nota kertas bernuansa Beige */}
        <article className="print-card rounded-xl bg-[var(--beige)] border border-[var(--navy)]/20 p-6 sm:p-8 space-y-6 text-[var(--navy)]">
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[var(--navy)]/20">
            <div>
              <h1 className="font-heading text-2xl font-bold">
                {store.storeName}
              </h1>
              <p className="text-xs mt-1 max-w-sm">{store.address}</p>
              {store.phone ? (
                <p className="text-xs mt-0.5 tabular-nums">
                  Telp: {store.phone}
                </p>
              ) : null}
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider">
                Nota Transaksi
              </p>
              <p className="font-heading text-lg font-bold tabular-nums mt-0.5">
                {order.orderNumber}
              </p>
              <p className="text-xs tabular-nums">
                {formatDateTimeID(order.createdAt, store.timezone)}
              </p>
            </div>
          </header>

          <section className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
            <div>
              <p className="text-xs uppercase font-semibold">Pelanggan</p>
              <p className="font-semibold mt-0.5">{order.customerName}</p>
              <p className="tabular-nums">{order.customerPhone}</p>
              {order.turnaroundNameSnapshot ? (
                <p className="mt-1">
                  Paket: <strong>{order.turnaroundNameSnapshot}</strong>
                  {order.turnaroundPricePerKgSnapshot
                    ? ` (${formatRupiah(order.turnaroundPricePerKgSnapshot)}/kg)`
                    : ""}
                </p>
              ) : null}
            </div>
            <div className="text-right">
              <p className="text-xs uppercase font-semibold">Status</p>
              <p className="font-semibold mt-0.5">
                {LAUNDRY_STATUS_LABELS[order.laundryStatus]}
              </p>
              <p className="font-semibold">
                {PAYMENT_STATUS_LABELS[order.paymentStatus]}
              </p>
              <p className="text-xs mt-1 tabular-nums">
                Siap di gerai:{" "}
                {formatDateTimeID(
                  order.estimatedReadyAtStoreAt ?? order.estimatedCompletionAt,
                  store.timezone
                )}
              </p>
              {deliveryTrip?.scheduledDate ? (
                <p className="text-xs tabular-nums">
                  Antar kurir: {deliveryTrip.scheduledDate} (
                  {deliveryTrip.windowStart}–{deliveryTrip.windowEnd})
                </p>
              ) : null}
            </div>
          </section>

          <section className="border-y border-[var(--navy)]/20 py-4">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--navy)]/15 text-left">
                  <th className="pb-2 font-semibold">Layanan</th>
                  <th className="pb-2 font-semibold text-right">Jumlah</th>
                  <th className="pb-2 font-semibold text-right">Tarif</th>
                  <th className="pb-2 font-semibold text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--navy)]/10">
                {order.items.map((item) => {
                  const qty =
                    item.actualQty != null
                      ? Number(item.actualQty)
                      : Number(item.estimatedQty);
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-2">
                        <span className="font-semibold">
                          {item.serviceNameSnapshot}
                        </span>
                        {item.actualQty == null ? (
                          <span className="block text-[11px]">(Estimasi)</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">
                        {formatQty(qty, item.pricingUnitSnapshot)}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">
                        {formatRupiah(item.unitPriceSnapshot)}
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">
                        {formatRupiah(
                          item.actualLineTotal ?? item.estimatedLineTotal
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span>Subtotal layanan</span>
              <span className="tabular-nums font-semibold">
                {formatRupiah(order.finalSubtotal ?? order.estimatedSubtotal)}
              </span>
            </div>
            {order.fulfillmentMode === "PICKUP_DELIVERY" ? (
              <>
                <div className="flex justify-between">
                  <span>Ongkos jemput</span>
                  <span className="tabular-nums">
                    {formatRupiah(order.pickupFeeSnapshot)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Ongkos antar</span>
                  <span className="tabular-nums">
                    {formatRupiah(order.deliveryFeeSnapshot)}
                  </span>
                </div>
              </>
            ) : null}
            {order.extraFeeAmount > 0 ? (
              <div className="flex justify-between">
                <span>
                  Biaya tambahan{" "}
                  {order.extraFeeNote ? `(${order.extraFeeNote})` : ""}
                </span>
                <span className="tabular-nums">
                  {formatRupiah(order.extraFeeAmount)}
                </span>
              </div>
            ) : null}
            <div className="pt-2.5 mt-2 border-t border-[var(--navy)]/25 flex justify-between items-baseline">
              <span className="font-heading font-bold text-base">
                {order.finalTotal != null ? "Total Tagihan" : "Perkiraan Total"}
              </span>
              <span className="font-heading font-bold text-xl tabular-nums">
                {formatRupiah(order.finalTotal ?? order.estimatedTotal)}
              </span>
            </div>

            {order.cashReceipt ? (
              <div className="pt-2 text-xs tabular-nums space-y-0.5">
                <div className="flex justify-between">
                  <span>Tunai diterima ({order.cashReceipt.receivedByName})</span>
                  <span>{formatRupiah(order.cashReceipt.cashTendered)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Uang kembali</span>
                  <span>{formatRupiah(order.cashReceipt.changeAmount)}</span>
                </div>
              </div>
            ) : null}

            {order.paymentAttempts[0] ? (
              <div className="pt-2 text-xs tabular-nums">
                Lunas digital via{" "}
                {order.paymentAttempts[0].paymentType || "Midtrans"} (Ref:{" "}
                {order.paymentAttempts[0].merchantReference})
              </div>
            ) : null}
          </section>

          {/* QR Pelacakan Terbatas */}
          <footer className="pt-5 border-t border-[var(--navy)]/20 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs space-y-1 text-center sm:text-left">
              <p className="font-semibold">Lacak status cucian lewat QR</p>
              <p>
                Pindai QR di samping untuk melihat tahap cucian dan perkiraan
                selesai tanpa perlu masuk akun.
              </p>
              <p>
                Pewangi: <strong>{order.fragrancePreference}</strong> · Jumlah
                kantong: <strong>{order.bagCount}</strong>
              </p>
              {trackingToken ? (
                <p className="no-print pt-1">
                  <Link
                    href={`/lacak?token=${encodeURIComponent(trackingToken)}`}
                    className="underline font-semibold"
                  >
                    Buka tautan pelacakan publik
                  </Link>
                </p>
              ) : null}
            </div>
            <div className="bg-[var(--white)] p-2 rounded-lg border border-[var(--navy)]/15 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/orders/${order.id}/qr`}
                alt={`Kode QR pelacakan pesanan ${order.orderNumber}`}
                width={116}
                height={116}
                className="w-[116px] h-[116px]"
              />
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
