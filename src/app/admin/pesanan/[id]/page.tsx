import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  AdminOrderWorkbench,
  type AdminOrderFull,
} from "@/components/AdminOrderWorkbench";
import { decryptTrackingToken } from "@/lib/crypto";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { getStoreDateKey } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [store, order] = await Promise.all([
    getStoreConfig(),
    prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        quoteVersions: { orderBy: { versionNumber: "desc" } },
        trips: {
          include: {
            attempts: { orderBy: { attemptNumber: "desc" } },
          },
        },
        statusEvents: { orderBy: { createdAt: "desc" } },
        paymentAttempts: {
          include: {
            providerEvents: { orderBy: { receivedAt: "desc" } },
          },
          orderBy: { createdAt: "desc" },
        },
        cashReceipt: true,
        paymentCorrections: { orderBy: { effectiveAt: "desc" } },
      },
    }),
  ]);

  if (!order) notFound();

  const midtrans = getMidtransConfig();
  const todayKey = getStoreDateKey(new Date(), store.timezone);
  let rawTrackingToken: string | null = null;
  try {
    rawTrackingToken = decryptTrackingToken(order.trackingTokenEnc);
  } catch {
    rawTrackingToken = null;
  }

  const serialized: AdminOrderFull = {
    id: order.id,
    orderNumber: order.orderNumber,
    version: order.version,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    sourceChannel: order.sourceChannel,
    fulfillmentMode: order.fulfillmentMode,
    paymentMethod: order.paymentMethod,
    laundryStatus: order.laundryStatus,
    paymentStatus: order.paymentStatus,
    zoneId: order.zoneId,
    zoneNameSnapshot: order.zoneNameSnapshot,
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
      serviceNameSnapshot: i.serviceNameSnapshot,
      pricingUnitSnapshot: i.pricingUnitSnapshot,
      speedTier: i.speedTier,
      unitPriceSnapshot: i.unitPriceSnapshot,
      minimumQtySnapshot: Number(i.minimumQtySnapshot),
      estimatedQty: Number(i.estimatedQty),
      actualQty: i.actualQty != null ? Number(i.actualQty) : null,
      estimatedLineTotal: i.estimatedLineTotal,
      actualLineTotal: i.actualLineTotal,
    })),
    quoteVersions: order.quoteVersions.map((q) => ({
      id: q.id,
      versionNumber: q.versionNumber,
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
      attempts: t.attempts.map((a) => ({
        id: a.id,
        attemptNumber: a.attemptNumber,
        outcome: a.outcome,
        courierName: a.courierName,
        note: a.note,
        attemptedAt: a.attemptedAt.toISOString(),
      })),
    })),
    statusEvents: order.statusEvents.map((e) => ({
      id: e.id,
      toLaundryStatus: e.toLaundryStatus,
      publicMessage: e.publicMessage,
      internalNote: e.internalNote,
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
      fraudStatus: a.fraudStatus,
      paidAt: a.paidAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
      providerEvents: a.providerEvents.map((pe) => ({
        id: pe.id,
        source: pe.source,
        providerStatus: pe.providerStatus,
        processingOutcome: pe.processingOutcome,
        receivedAt: pe.receivedAt.toISOString(),
      })),
    })),
    cashReceipt: order.cashReceipt
      ? {
          billAmount: order.cashReceipt.billAmount,
          cashTendered: order.cashReceipt.cashTendered,
          changeAmount: order.cashReceipt.changeAmount,
          handoverChannel: order.cashReceipt.handoverChannel,
          receivedByName: order.cashReceipt.receivedByName,
          receivedAt: order.cashReceipt.receivedAt.toISOString(),
          note: order.cashReceipt.note,
        }
      : null,
    paymentCorrections: order.paymentCorrections.map((c) => ({
      id: c.id,
      correctionType: c.correctionType,
      amount: c.amount,
      reason: c.reason,
      recordedByName: c.recordedByName,
      effectiveAt: c.effectiveAt.toISOString(),
    })),
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-8 space-y-5">
      <Link
        href="/admin/pesanan"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--navy)] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali ke antrean pesanan
      </Link>
      <AdminOrderWorkbench
        order={serialized}
        storeName={store.storeName}
        trackingToken={rawTrackingToken}
        timezone={store.timezone}
        todayKey={todayKey}
        digitalConfigured={midtrans.configured}
      />
    </div>
  );
}
