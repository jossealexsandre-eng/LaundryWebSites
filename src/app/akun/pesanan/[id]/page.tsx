import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  CustomerOrderDetailClient,
  type SerializedOrderDetail,
} from "@/components/CustomerOrderDetailClient";
import { getCurrentActor } from "@/lib/auth-guard";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { getStoreDateKey } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function CustomerOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const actor = await getCurrentActor();
  const { id } = await params;
  const sp = await searchParams;

  if (!actor) {
    redirect(`/masuk?next=${encodeURIComponent(`/akun/pesanan/${id}`)}`);
  }

  const [store, order] = await Promise.all([
    getStoreConfig(),
    prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        quoteVersions: { orderBy: { versionNumber: "desc" } },
        trips: true,
        statusEvents: { orderBy: { createdAt: "desc" } },
        paymentAttempts: { orderBy: { createdAt: "desc" } },
        cashReceipt: true,
      },
    }),
  ]);

  if (!order) {
    notFound();
  }

  // Strict server ownership guard
  if (actor.role !== "ADMIN" && order.customerId !== actor.id) {
    redirect("/akun/pesanan");
  }

  const midtrans = getMidtransConfig();
  const todayKey = getStoreDateKey(new Date(), store.timezone);

  const serialized: SerializedOrderDetail = {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    fulfillmentMode: order.fulfillmentMode,
    paymentMethod: order.paymentMethod,
    laundryStatus: order.laundryStatus,
    paymentStatus: order.paymentStatus,
    zoneId: order.zoneId,
    zoneNameSnapshot: order.zoneNameSnapshot,
    recipientNameSnapshot: order.recipientNameSnapshot,
    streetAddressSnapshot: order.streetAddressSnapshot,
    kelurahanSnapshot: order.kelurahanSnapshot,
    kecamatanSnapshot: order.kecamatanSnapshot,
    postalCodeSnapshot: order.postalCodeSnapshot,
    addressNotesSnapshot: order.addressNotesSnapshot,
    fragrancePreference: order.fragrancePreference,
    careNotes: order.careNotes,
    pickupFeeSnapshot: order.pickupFeeSnapshot,
    deliveryFeeSnapshot: order.deliveryFeeSnapshot,
    extraFeeAmount: order.extraFeeAmount,
    extraFeeNote: order.extraFeeNote,
    estimatedSubtotal: order.estimatedSubtotal,
    estimatedTotal: order.estimatedTotal,
    finalSubtotal: order.finalSubtotal,
    finalTotal: order.finalTotal,
    currentQuoteVersion: order.currentQuoteVersion,
    approvedQuoteVersion: order.approvedQuoteVersion,
    turnaroundCodeSnapshot: order.turnaroundCodeSnapshot,
    turnaroundNameSnapshot: order.turnaroundNameSnapshot,
    turnaroundPricePerKgSnapshot: order.turnaroundPricePerKgSnapshot,
    productionStartedAt: order.productionStartedAt?.toISOString() ?? null,
    estimatedReadyAtStoreAt:
      order.estimatedReadyAtStoreAt?.toISOString() ?? null,
    bagCount: order.bagCount,
    weighingPhotoUrl: order.weighingPhotoUrl,
    estimatedCompletionAt: order.estimatedCompletionAt?.toISOString() ?? null,
    handedOverTo: order.handedOverTo,
    handedOverAt: order.handedOverAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((i) => ({
      id: i.id,
      serviceId: i.serviceId,
      serviceNameSnapshot: i.serviceNameSnapshot,
      pricingUnitSnapshot: i.pricingUnitSnapshot,
      speedTier: i.speedTier,
      unitPriceSnapshot: i.unitPriceSnapshot,
      minimumQtySnapshot: Number(i.minimumQtySnapshot),
      estimatedQty: Number(i.estimatedQty),
      actualQty: i.actualQty != null ? Number(i.actualQty) : null,
      estimatedLineTotal: i.estimatedLineTotal,
      actualLineTotal: i.actualLineTotal,
      careNote: i.careNote,
    })),
    quoteVersions: order.quoteVersions.map((q) => ({
      id: q.id,
      versionNumber: q.versionNumber,
      subtotalAmount: q.subtotalAmount,
      pickupFee: q.pickupFee,
      deliveryFee: q.deliveryFee,
      extraFee: q.extraFee,
      extraFeeNote: q.extraFeeNote,
      totalAmount: q.totalAmount,
      differenceAmount: q.differenceAmount,
      differenceExplanation: q.differenceExplanation,
      weighingPhotoUrl: q.weighingPhotoUrl,
      status: q.status,
      customerResponseNote: q.customerResponseNote,
      createdAt: q.createdAt.toISOString(),
    })),
    trips: order.trips.map((t) => ({
      id: t.id,
      tripType: t.tripType,
      status: t.status,
      scheduledDate: t.scheduledDate,
      windowStart: t.windowStart,
      windowEnd: t.windowEnd,
      courierName: t.courierName,
      recipientName: t.recipientName,
      notes: t.notes,
    })),
    statusEvents: order.statusEvents.map((e) => ({
      id: e.id,
      toLaundryStatus: e.toLaundryStatus,
      publicMessage: e.publicMessage,
      actorName: e.actorName,
      createdAt: e.createdAt.toISOString(),
    })),
    paymentAttempts: order.paymentAttempts.map((a) => ({
      id: a.id,
      merchantReference: a.merchantReference,
      grossAmount: a.grossAmount,
      status: a.status,
      redirectUrl: a.redirectUrl,
      paymentType: a.paymentType,
      paidAt: a.paidAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    })),
    cashReceipt: order.cashReceipt
      ? {
          billAmount: order.cashReceipt.billAmount,
          cashTendered: order.cashReceipt.cashTendered,
          changeAmount: order.cashReceipt.changeAmount,
          handoverChannel: order.cashReceipt.handoverChannel,
          receivedByName: order.cashReceipt.receivedByName,
          receivedAt: order.cashReceipt.receivedAt.toISOString(),
        }
      : null,
  };

  return (
    <div className="bg-[var(--beige)]/45 py-8 sm:py-12 min-h-[75vh]">
      <div className="max-w-[920px] mx-auto px-5 space-y-5">
        <Link
          href={actor.role === "ADMIN" ? "/admin/pesanan" : "/akun/pesanan"}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--navy)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke daftar pesanan
        </Link>

        <CustomerOrderDetailClient
          order={serialized}
          timezone={store.timezone}
          todayKey={todayKey}
          digitalConfigured={midtrans.configured}
          paymentReturned={sp.payment === "return"}
        />
      </div>
    </div>
  );
}
