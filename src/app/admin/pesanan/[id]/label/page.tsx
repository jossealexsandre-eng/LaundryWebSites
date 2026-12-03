import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { formatDateTimeID } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function BagLabelPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [store, order] = await Promise.all([
    getStoreConfig(),
    prisma.order.findUnique({
      where: { id },
      include: { items: true },
    }),
  ]);

  if (!order) notFound();

  const totalBags = Math.max(1, order.bagCount);
  const labels = Array.from({ length: totalBags }, (_, idx) => idx + 1);

  return (
    <div className="bg-[var(--white)] py-8 min-h-[75vh]">
      <div className="max-w-[720px] mx-auto px-5 space-y-6">
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href={`/admin/pesanan/${order.id}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--navy)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke layar kerja
          </Link>
          <PrintButton label={`Cetak ${totalBags} label kantong`} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {labels.map((num) => (
            <article
              key={num}
              className="print-card rounded-xl border-2 border-[var(--navy)] bg-[var(--beige)] p-5 space-y-3 text-[var(--navy)]"
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--navy)]/25">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider">
                    {store.storeName}
                  </p>
                  <p className="font-heading text-xl font-bold tabular-nums">
                    {order.orderNumber}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-[var(--navy)] text-white font-heading font-bold text-sm tabular-nums">
                  {num} dari {totalBags}
                </span>
              </div>

              <div className="text-xs space-y-1">
                <p>
                  <strong>Pelanggan:</strong> {order.customerName}
                </p>
                {order.turnaroundNameSnapshot ? (
                  <p>
                    <strong>Waktu pengerjaan:</strong>{" "}
                    <span className="px-1.5 py-0.5 rounded bg-[var(--navy)] text-white font-semibold">
                      {order.turnaroundNameSnapshot}
                    </span>
                  </p>
                ) : null}
                <p>
                  <strong>Layanan:</strong>{" "}
                  {order.items.map((i) => i.serviceNameSnapshot).join(", ")}
                </p>
                <p>
                  <strong>Pewangi:</strong> {order.fragrancePreference}
                </p>
                {order.careNotes ? (
                  <p className="p-2 rounded bg-[var(--white)] border border-[var(--navy)]/20 font-semibold">
                    Catatan: {order.careNotes}
                  </p>
                ) : null}
                <p className="tabular-nums pt-1">
                  Masuk: {formatDateTimeID(order.createdAt, store.timezone)}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
