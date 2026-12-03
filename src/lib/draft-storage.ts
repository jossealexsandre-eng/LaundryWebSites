"use client";

import type { FulfillmentMode, PaymentMethod, SpeedTier } from "@prisma/client";

export interface BookingDraftItem {
  serviceId: string;
  speedTier: SpeedTier;
  estimatedQty: number;
  careNote?: string;
}

export interface BookingDraft {
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  turnaroundPackageCode?: string;
  productionSlotId?: string;
  productionDate?: string;
  zoneId?: string;
  slotId?: string;
  slotDate?: string;
  items: BookingDraftItem[];
  fragrancePreference: string;
  careNotes: string;
  recipientName?: string;
  phone?: string;
  streetAddress?: string;
  kelurahan?: string;
  kecamatan?: string;
  postalCode?: string;
  addressNotes?: string;
  savedAt: string;
}

const DRAFT_KEY = "cleanly_booking_draft_v1";

export function saveBookingDraft(draft: Partial<BookingDraft>) {
  if (typeof window === "undefined") return;
  const current = loadBookingDraft();
  const merged: BookingDraft = {
    fulfillmentMode: draft.fulfillmentMode ?? current?.fulfillmentMode ?? "PICKUP_DELIVERY",
    paymentMethod: draft.paymentMethod ?? current?.paymentMethod ?? "CASH",
    turnaroundPackageCode:
      draft.turnaroundPackageCode !== undefined
        ? draft.turnaroundPackageCode
        : current?.turnaroundPackageCode,
    productionSlotId:
      draft.productionSlotId !== undefined
        ? draft.productionSlotId
        : current?.productionSlotId,
    productionDate:
      draft.productionDate !== undefined
        ? draft.productionDate
        : current?.productionDate,
    zoneId: draft.zoneId !== undefined ? draft.zoneId : current?.zoneId,
    slotId: draft.slotId !== undefined ? draft.slotId : current?.slotId,
    slotDate: draft.slotDate !== undefined ? draft.slotDate : current?.slotDate,
    items: draft.items ?? current?.items ?? [],
    fragrancePreference:
      draft.fragrancePreference ?? current?.fragrancePreference ?? "Tanpa pewangi",
    careNotes: draft.careNotes ?? current?.careNotes ?? "",
    recipientName: draft.recipientName ?? current?.recipientName,
    phone: draft.phone ?? current?.phone,
    streetAddress: draft.streetAddress ?? current?.streetAddress,
    kelurahan: draft.kelurahan ?? current?.kelurahan,
    kecamatan: draft.kecamatan ?? current?.kecamatan,
    postalCode: draft.postalCode ?? current?.postalCode,
    addressNotes: draft.addressNotes ?? current?.addressNotes,
    savedAt: new Date().toISOString(),
  };
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(merged));
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota errors
  }
}

export function loadBookingDraft(): BookingDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.sessionStorage.getItem(DRAFT_KEY) ||
      window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BookingDraft;
  } catch {
    return null;
  }
}

export function clearBookingDraft() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
