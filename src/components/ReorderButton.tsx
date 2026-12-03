"use client";

import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { saveBookingDraft } from "@/lib/draft-storage";

export function ReorderButton({
  order,
  compact = false,
}: {
  order: {
    fulfillmentMode: "PICKUP_DELIVERY" | "SELF_DROPOFF";
    paymentMethod: "CASH" | "DIGITAL";
    turnaroundCodeSnapshot?: string | null;
    zoneId: string | null;
    fragrancePreference: string;
    careNotes: string | null;
    recipientNameSnapshot: string | null;
    customerPhone: string;
    streetAddressSnapshot: string | null;
    kelurahanSnapshot: string | null;
    kecamatanSnapshot: string | null;
    postalCodeSnapshot: string | null;
    addressNotesSnapshot: string | null;
    items: Array<{
      serviceId: string | null;
      speedTier: "REGULAR" | "EXPRESS";
      estimatedQty: number;
      actualQty: number | null;
      careNote: string | null;
    }>;
  };
  compact?: boolean;
}) {
  const router = useRouter();

  const handleReorder = () => {
    const validItems = order.items
      .filter((i): i is typeof i & { serviceId: string } => Boolean(i.serviceId))
      .map((i) => ({
        serviceId: i.serviceId,
        speedTier: i.speedTier,
        estimatedQty: i.actualQty ?? i.estimatedQty,
        careNote: i.careNote || undefined,
      }));

    saveBookingDraft({
      fulfillmentMode: order.fulfillmentMode,
      paymentMethod: order.paymentMethod,
      turnaroundPackageCode: order.turnaroundCodeSnapshot || undefined,
      productionSlotId: undefined,
      zoneId: order.zoneId || undefined,
      slotId: undefined, // Validasi ulang slot baru
      slotDate: undefined,
      items: validItems,
      fragrancePreference: order.fragrancePreference,
      careNotes: order.careNotes || "",
      recipientName: order.recipientNameSnapshot || undefined,
      phone: order.customerPhone,
      streetAddress: order.streetAddressSnapshot || undefined,
      kelurahan: order.kelurahanSnapshot || undefined,
      kecamatan: order.kecamatanSnapshot || undefined,
      postalCode: order.postalCodeSnapshot || undefined,
      addressNotes: order.addressNotesSnapshot || undefined,
    });
    router.push("/pesan");
  };

  return (
    <button
      type="button"
      onClick={handleReorder}
      className={compact ? "btn-secondary text-xs min-h-[40px] px-3" : "btn-secondary"}
    >
      <RotateCcw className="w-4 h-4" />
      Pesan lagi
    </button>
  );
}
