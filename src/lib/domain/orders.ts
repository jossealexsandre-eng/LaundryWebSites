import type {
  FulfillmentMode,
  LaundryStatus,
  PaymentMethod,
  PaymentStatus,
  SpeedTier,
} from "@prisma/client";
import { DomainError, type AuthenticatedActor } from "@/lib/auth-guard";
import {
  encryptTrackingToken,
  generateOrderNumber,
  generateTrackingToken,
  hashTrackingToken,
} from "@/lib/crypto";
import {
  buildDifferenceExplanation,
  calculateOrderPricing,
  type PricingCalculationResult,
  type PricingLineInput,
} from "@/lib/domain/pricing";
import {
  findAlternativeSlots,
  releaseSlotReservationAtomic,
  reserveSlotAtomic,
} from "@/lib/domain/slots";
import {
  checkTurnaroundAvailability,
  computeEstimatedReadyAt,
  getActiveTurnaroundPackages,
  getStoreScheduleContext,
  releaseProductionSlotReservationAtomic,
  reserveProductionSlotAtomic,
} from "@/lib/domain/turnaround";
import {
  assertLaundryTransition,
  canCustomerCancelOrReschedule,
  canStartWashing,
  getReadyStatusForMode,
  isAttemptTerminal,
  isPaymentSettled,
  LAUNDRY_STATUS_LABELS,
} from "@/lib/domain/status";
import { getStoreDateKey } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export interface BookingItemInput {
  serviceId: string;
  speedTier: SpeedTier;
  estimatedQty: number;
  careNote?: string;
}

export interface CreateOnlineOrderInput {
  idempotencyKey?: string;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  items: BookingItemInput[];
  turnaroundPackageCode?: string;
  productionSlotId?: string;
  productionDate?: string;
  fragrancePreference: string;
  careNotes?: string;
  // Required when PICKUP_DELIVERY
  zoneId?: string;
  slotId?: string;
  addressLabel?: string;
  recipientName?: string;
  phone: string;
  streetAddress?: string;
  kelurahan?: string;
  kecamatan?: string;
  postalCode?: string;
  addressNotes?: string;
  // Optional clock override for deterministic tests
  nowOverride?: Date;
}

export async function createOnlineOrder(
  actor: AuthenticatedActor,
  input: CreateOnlineOrderInput
) {
  // Idempotent retry protection
  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true, trips: true },
    });
    if (existing) {
      if (existing.customerId !== actor.id && actor.role !== "ADMIN") {
        throw new DomainError("Kunci idempotensi sudah dipakai.", { status: 409 });
      }
      return { order: existing, deduplicated: true };
    }
  }

  const setting = await prisma.storeSetting.findUnique({
    where: { id: "default" },
  });
  const timezone = setting?.timezone || "Asia/Jakarta";

  if (input.paymentMethod === "CASH" && setting && !setting.allowCash) {
    throw new DomainError("Pembayaran tunai sedang tidak diaktifkan toko.", {
      status: 400,
    });
  }
  if (input.paymentMethod === "DIGITAL" && setting && !setting.allowDigital) {
    throw new DomainError("Pembayaran digital sedang tidak diaktifkan toko.", {
      status: 400,
    });
  }
  if (
    input.fulfillmentMode === "PICKUP_DELIVERY" &&
    setting &&
    !setting.allowPickupDelivery
  ) {
    throw new DomainError("Layanan antar-jemput sedang tidak diaktifkan toko.", {
      status: 400,
    });
  }
  if (
    input.fulfillmentMode === "SELF_DROPOFF" &&
    setting &&
    !setting.allowSelfDropoff
  ) {
    throw new DomainError(
      "Layanan antar & ambil sendiri di gerai sedang tidak diaktifkan toko.",
      { status: 400 }
    );
  }

  if (!input.items.length) {
    throw new DomainError("Pilih minimal satu layanan cucian.", { status: 400 });
  }

  const serviceIds = Array.from(new Set(input.items.map((i) => i.serviceId)));
  const [dbServices, turnaroundPackages, schedule] = await Promise.all([
    prisma.laundryService.findMany({
      where: { id: { in: serviceIds }, isActive: true, archivedAt: null },
    }),
    getActiveTurnaroundPackages(),
    getStoreScheduleContext(),
  ]);
  const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

  const hasKgItems = input.items.some(
    (i) => serviceMap.get(i.serviceId)?.pricingUnit === "KG"
  );

  // Resolve turnaround package for KG services (default Reguler · 2 Hari if omitted)
  let selectedPkg = null;
  if (hasKgItems) {
    if (input.turnaroundPackageCode) {
      selectedPkg =
        turnaroundPackages.find((p) => p.code === input.turnaroundPackageCode) ||
        null;
      if (!selectedPkg) {
        throw new DomainError(
          "Paket waktu pengerjaan yang dipilih tidak tersedia atau nonaktif.",
          { status: 400, code: "TURNAROUND_UNAVAILABLE" }
        );
      }
    } else {
      selectedPkg =
        turnaroundPackages.find((p) => p.isRecommended) ||
        turnaroundPackages[0] ||
        null;
    }
  }

  const kgServiceIds: string[] = [];
  let totalEstimatedKg = 0;

  const pricingLines: PricingLineInput[] = [];
  const itemMeta: Array<{
    serviceId: string;
    serviceName: string;
    pricingUnit: "KG" | "ITEM";
    speedTier: SpeedTier;
    turnaroundCode?: string | null;
    turnaroundName?: string | null;
    turnaroundDurationLabel?: string | null;
    unitPrice: number;
    minimumQty: number;
    estimatedHours: number;
    estimatedQty: number;
    careNote?: string;
  }> = [];

  for (let i = 0; i < input.items.length; i++) {
    const reqItem = input.items[i]!;
    const svc = serviceMap.get(reqItem.serviceId);
    if (!svc) {
      throw new DomainError(
        "Salah satu layanan yang dipilih sudah tidak aktif di katalog. Muat ulang tarif terkini.",
        { status: 400, code: "SERVICE_UNAVAILABLE" }
      );
    }

    if (svc.pricingUnit === "KG" && selectedPkg) {
      kgServiceIds.push(svc.id);
      totalEstimatedKg += reqItem.estimatedQty;
      const pkgHours =
        selectedPkg.durationUnit === "HOURS"
          ? selectedPkg.durationValue
          : selectedPkg.durationValue * 24;
      const tier: SpeedTier =
        selectedPkg.group === "EXPRESS_HOURLY" ? "EXPRESS" : "REGULAR";

      pricingLines.push({
        lineId: `item-${i}`,
        serviceId: svc.id,
        serviceName: svc.name,
        pricingUnit: "KG",
        speedTier: tier,
        unitPrice: selectedPkg.pricePerKg, // Tarif penuh per kg dari paket waktu pengerjaan
        minimumQty: Number(svc.minimumQty),
        qty: reqItem.estimatedQty,
      });

      itemMeta.push({
        serviceId: svc.id,
        serviceName: svc.name,
        pricingUnit: "KG",
        speedTier: tier,
        turnaroundCode: selectedPkg.code,
        turnaroundName: selectedPkg.displayName,
        turnaroundDurationLabel: selectedPkg.durationLabel,
        unitPrice: selectedPkg.pricePerKg,
        minimumQty: Number(svc.minimumQty),
        estimatedHours: pkgHours,
        estimatedQty: reqItem.estimatedQty,
        careNote: reqItem.careNote?.trim() || undefined,
      });
      continue;
    }

    // Layanan per potong (seperti Bed Cover) tetap memakai tarif dan durasi katalognya sendiri
    const useExpress =
      reqItem.speedTier === "EXPRESS" &&
      svc.expressAvailable &&
      svc.expressPriceAmount != null;
    const unitPrice = useExpress ? svc.expressPriceAmount! : svc.priceAmount;
    const estimatedHours =
      useExpress && svc.expressHours ? svc.expressHours : svc.estimatedHours;
    const minimumQty = Number(svc.minimumQty);

    pricingLines.push({
      lineId: `item-${i}`,
      serviceId: svc.id,
      serviceName: svc.name,
      pricingUnit: svc.pricingUnit,
      speedTier: useExpress ? "EXPRESS" : "REGULAR",
      unitPrice,
      minimumQty,
      qty: reqItem.estimatedQty,
    });

    itemMeta.push({
      serviceId: svc.id,
      serviceName: svc.name,
      pricingUnit: svc.pricingUnit,
      speedTier: useExpress ? "EXPRESS" : "REGULAR",
      turnaroundCode: null,
      turnaroundName: null,
      turnaroundDurationLabel: null,
      unitPrice,
      minimumQty,
      estimatedHours,
      estimatedQty: reqItem.estimatedQty,
      careNote: reqItem.careNote?.trim() || undefined,
    });
  }

  let zone = null;
  if (input.fulfillmentMode === "PICKUP_DELIVERY") {
    if (!input.zoneId || !input.slotId || !input.streetAddress?.trim()) {
      throw new DomainError(
        "Lengkapi zona cakupan, alamat jemput, dan slot jadwal penjemputan.",
        { status: 400 }
      );
    }
    zone = await prisma.serviceZone.findFirst({
      where: { id: input.zoneId, isActive: true },
    });
    if (!zone) {
      throw new DomainError(
        "Wilayah alamat di luar cakupan antar-jemput. Anda tetap dapat memilih layanan antar & ambil sendiri di gerai.",
        { status: 400, code: "OUT_OF_COVERAGE" }
      );
    }
  }

  const calc = calculateOrderPricing({
    lines: pricingLines,
    fulfillmentMode: input.fulfillmentMode,
    pickupFee: zone?.pickupFee ?? 0,
    deliveryFee: zone?.deliveryFee ?? 0,
  });

  const now = input.nowOverride ?? new Date();
  const billableKg = calc.kiloanGroups.reduce((s, g) => s + g.billableQty, 0);

  // Validate turnaround package availability (especially Kilat weight/service/cutoff/slot rules)
  let resolvedProductionSlotId = input.productionSlotId || null;
  let estimatedReadyAtStoreAt: Date;

  if (selectedPkg) {
    const avail = await checkTurnaroundAvailability({
      packageCode: selectedPkg.code,
      serviceIds: kgServiceIds,
      estimatedWeightKg: totalEstimatedKg,
      billableWeightKg: billableKg || totalEstimatedKg,
      requestedDate: input.productionDate,
      now,
    });

    if (!avail.available) {
      // Allow booking an explicit future productionSlotId if chosen by customer from nextSlots
      const explicitFutureAllowed =
        resolvedProductionSlotId &&
        avail.reasonCode !== "INELIGIBLE_SERVICE" &&
        avail.reasonCode !== "OVER_MAX_WEIGHT" &&
        avail.nextSlots.some((ns) => ns.id === resolvedProductionSlotId);

      if (!explicitFutureAllowed) {
        throw new DomainError(
          avail.reason ||
          `Paket ${selectedPkg.displayName} tidak tersedia saat ini.`,
          {
            status: 409,
            code: avail.reasonCode || "TURNAROUND_UNAVAILABLE",
            details: {
              nextSlots: avail.nextSlots,
              alternativePackages: avail.alternativePackages,
            },
          }
        );
      }
    }

    if (!resolvedProductionSlotId) {
      resolvedProductionSlotId =
        avail.availableSlots[0]?.id ?? avail.nextSlots[0]?.id ?? null;
    }

    const chosenProdSlot =
      avail.availableSlots.find((s) => s.id === resolvedProductionSlotId) ||
      avail.nextSlots.find((s) => s.id === resolvedProductionSlotId);

    estimatedReadyAtStoreAt = chosenProdSlot
      ? new Date(chosenProdSlot.estimatedReadyAt)
      : computeEstimatedReadyAt({
        startAt: now,
        durationUnit: selectedPkg.durationUnit,
        durationValue: selectedPkg.durationValue,
        schedule,
      });
  } else {
    const maxHours = Math.max(...itemMeta.map((m) => m.estimatedHours), 24);
    estimatedReadyAtStoreAt = new Date(now.getTime() + maxHours * 3600_000);
  }

  const estimatedCompletionAt = estimatedReadyAtStoreAt;
  const storeDateKey = getStoreDateKey(now, timezone);
  const orderNumber = generateOrderNumber(storeDateKey);
  const rawTrackingToken = generateTrackingToken();
  const trackingTokenHash = hashTrackingToken(rawTrackingToken);
  const trackingTokenEnc = encryptTrackingToken(rawTrackingToken);

  const initialLaundryStatus: LaundryStatus =
    input.fulfillmentMode === "PICKUP_DELIVERY"
      ? "SUBMITTED"
      : "AWAITING_DROPOFF";
  const initialPaymentStatus: PaymentStatus = "ESTIMATED";

  const createdOrder = await prisma.$transaction(async (tx) => {
    let reservedSlot = null;
    if (input.fulfillmentMode === "PICKUP_DELIVERY" && input.slotId && zone) {
      reservedSlot = await reserveSlotAtomic(tx, {
        slotId: input.slotId,
        expectedZoneId: zone.id,
        expectedTripType: "PICKUP",
      });
    }

    let reservedProdSlot = null;
    if (selectedPkg && resolvedProductionSlotId) {
      reservedProdSlot = await reserveProductionSlotAtomic(tx, {
        productionSlotId: resolvedProductionSlotId,
        expectedPackageId: selectedPkg.id,
      });
    }

    const fullAddressText =
      input.fulfillmentMode === "PICKUP_DELIVERY"
        ? [
          input.streetAddress?.trim(),
          input.kelurahan?.trim(),
          input.kecamatan?.trim(),
          input.postalCode?.trim(),
        ]
          .filter(Boolean)
          .join(", ")
        : null;

    const order = await tx.order.create({
      data: {
        orderNumber,
        idempotencyKey: input.idempotencyKey || null,
        customerId: actor.id,
        customerName: input.recipientName?.trim() || actor.name,
        customerPhone: input.phone.trim(),
        customerEmail: actor.email,
        sourceChannel: "ONLINE",
        fulfillmentMode: input.fulfillmentMode,
        paymentMethod: input.paymentMethod,
        laundryStatus: initialLaundryStatus,
        paymentStatus: initialPaymentStatus,
        zoneId: zone?.id ?? null,
        zoneNameSnapshot: zone?.name ?? null,
        addressLabelSnapshot: input.addressLabel?.trim() || null,
        recipientNameSnapshot: input.recipientName?.trim() || actor.name,
        streetAddressSnapshot: input.streetAddress?.trim() || null,
        kelurahanSnapshot: input.kelurahan?.trim() || null,
        kecamatanSnapshot: input.kecamatan?.trim() || null,
        postalCodeSnapshot: input.postalCode?.trim() || null,
        addressNotesSnapshot: input.addressNotes?.trim() || null,
        fragrancePreference:
          input.fragrancePreference.trim() || "Tanpa pewangi",
        careNotes: input.careNotes?.trim() || null,
        pickupFeeSnapshot: calc.pickupFee,
        deliveryFeeSnapshot: calc.deliveryFee,
        estimatedSubtotal: calc.subtotal,
        estimatedTotal: calc.total,
        turnaroundPackageId: selectedPkg?.id ?? null,
        turnaroundCodeSnapshot: selectedPkg?.code ?? null,
        turnaroundNameSnapshot: selectedPkg?.displayName ?? null,
        turnaroundDurationUnitSnapshot: selectedPkg?.durationUnit ?? null,
        turnaroundDurationValueSnapshot: selectedPkg?.durationValue ?? null,
        turnaroundPricePerKgSnapshot: selectedPkg?.pricePerKg ?? null,
        productionSlotId: reservedProdSlot?.id ?? null,
        estimatedReadyAtStoreAt,
        estimatedCompletionAt,
        trackingTokenHash,
        trackingTokenEnc,
        items: {
          create: itemMeta.map((m, idx) => ({
            serviceId: m.serviceId,
            serviceNameSnapshot: m.serviceName,
            pricingUnitSnapshot: m.pricingUnit,
            speedTier: m.speedTier,
            turnaroundCodeSnapshot: m.turnaroundCode ?? null,
            turnaroundNameSnapshot: m.turnaroundName ?? null,
            turnaroundDurationLabelSnapshot: m.turnaroundDurationLabel ?? null,
            unitPriceSnapshot: m.unitPrice,
            minimumQtySnapshot: m.minimumQty,
            estimatedHoursSnapshot: m.estimatedHours,
            estimatedQty: m.estimatedQty,
            estimatedLineTotal: calc.lines[idx]!.lineTotal,
            careNote: m.careNote ?? null,
          })),
        },
        statusEvents: {
          create: {
            fromLaundryStatus: null,
            toLaundryStatus: initialLaundryStatus,
            fromPaymentStatus: null,
            toPaymentStatus: initialPaymentStatus,
            publicMessage:
              input.fulfillmentMode === "PICKUP_DELIVERY"
                ? `Pesanan diajukan${selectedPkg ? ` (${selectedPkg.displayName})` : ""} dengan jadwal penjemputan ${reservedSlot?.slotDate} (${reservedSlot?.startTime}–${reservedSlot?.endTime}).`
                : `Pesanan diajukan${selectedPkg ? ` (${selectedPkg.displayName})` : ""} untuk antar & ambil sendiri di gerai.`,
            actorUserId: actor.id,
            actorName: actor.name,
          },
        },
      },
      include: { items: true },
    });

    if (reservedProdSlot) {
      await tx.productionSlotReservation.create({
        data: {
          productionSlotId: reservedProdSlot.id,
          orderId: order.id,
          status: "ACTIVE",
        },
      });
    }

    if (input.fulfillmentMode === "PICKUP_DELIVERY" && reservedSlot && zone) {
      const pickupTrip = await tx.orderTrip.create({
        data: {
          orderId: order.id,
          tripType: "PICKUP",
          status: "SCHEDULED",
          slotId: reservedSlot.id,
          scheduledDate: reservedSlot.slotDate,
          windowStart: reservedSlot.startTime,
          windowEnd: reservedSlot.endTime,
          zoneNameSnapshot: zone.name,
          addressSnapshot: fullAddressText,
          contactNameSnapshot: input.recipientName?.trim() || actor.name,
          contactPhoneSnapshot: input.phone.trim(),
          notes: input.addressNotes?.trim() || null,
        },
      });

      await tx.orderTrip.create({
        data: {
          orderId: order.id,
          tripType: "DELIVERY",
          status: "UNSCHEDULED",
          zoneNameSnapshot: zone.name,
          addressSnapshot: fullAddressText,
          contactNameSnapshot: input.recipientName?.trim() || actor.name,
          contactPhoneSnapshot: input.phone.trim(),
          notes: input.addressNotes?.trim() || null,
        },
      });

      await tx.slotReservation.create({
        data: {
          slotId: reservedSlot.id,
          orderId: order.id,
          tripId: pickupTrip.id,
          status: "ACTIVE",
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "ORDER_CREATED",
        entityType: "Order",
        entityId: order.id,
        summary: `Pesanan ${order.orderNumber} dibuat (${input.fulfillmentMode}, estimasi Rp${calc.total})`,
      },
    });

    return order;
  });

  return { order: createdOrder, deduplicated: false };
}

export interface WalkInItemInput {
  serviceId: string;
  speedTier: SpeedTier;
  actualQty: number;
  careNote?: string;
}

export interface CreateWalkInOrderInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  paymentMethod: PaymentMethod;
  turnaroundPackageCode?: string;
  productionSlotId?: string;
  fragrancePreference: string;
  careNotes?: string;
  bagCount?: number;
  extraFeeAmount?: number;
  extraFeeNote?: string;
  approveImmediatelyInStore: boolean;
  items: WalkInItemInput[];
}

export async function createWalkInCashierOrder(
  admin: AuthenticatedActor,
  input: CreateWalkInOrderInput
) {
  if (!input.items.length) {
    throw new DomainError("Pilih minimal satu layanan cucian.", { status: 400 });
  }

  const [setting, turnaroundPackages, schedule] = await Promise.all([
    prisma.storeSetting.findUnique({ where: { id: "default" } }),
    getActiveTurnaroundPackages(),
    getStoreScheduleContext(),
  ]);
  const timezone = setting?.timezone || "Asia/Jakarta";
  const storeDateKey = getStoreDateKey(new Date(), timezone);
  const orderNumber = generateOrderNumber(storeDateKey);

  const serviceIds = Array.from(new Set(input.items.map((i) => i.serviceId)));
  const dbServices = await prisma.laundryService.findMany({
    where: { id: { in: serviceIds }, isActive: true, archivedAt: null },
  });
  const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

  const hasKgItems = input.items.some(
    (i) => serviceMap.get(i.serviceId)?.pricingUnit === "KG"
  );
  const selectedPkg = hasKgItems
    ? turnaroundPackages.find((p) => p.code === input.turnaroundPackageCode) ||
    turnaroundPackages.find((p) => p.isRecommended) ||
    turnaroundPackages[0] ||
    null
    : null;

  const pricingLines: PricingLineInput[] = [];
  const itemMeta: Array<{
    serviceId: string;
    serviceName: string;
    pricingUnit: "KG" | "ITEM";
    speedTier: SpeedTier;
    turnaroundCode?: string | null;
    turnaroundName?: string | null;
    turnaroundDurationLabel?: string | null;
    unitPrice: number;
    minimumQty: number;
    estimatedHours: number;
    actualQty: number;
    careNote?: string;
  }> = [];

  for (let i = 0; i < input.items.length; i++) {
    const reqItem = input.items[i]!;
    const svc = serviceMap.get(reqItem.serviceId);
    if (!svc) {
      throw new DomainError("Layanan tidak ditemukan atau nonaktif.", {
        status: 400,
      });
    }

    if (svc.pricingUnit === "KG" && selectedPkg) {
      const pkgHours =
        selectedPkg.durationUnit === "HOURS"
          ? selectedPkg.durationValue
          : selectedPkg.durationValue * 24;
      const tier: SpeedTier =
        selectedPkg.group === "EXPRESS_HOURLY" ? "EXPRESS" : "REGULAR";

      pricingLines.push({
        lineId: `walkin-${i}`,
        serviceId: svc.id,
        serviceName: svc.name,
        pricingUnit: "KG",
        speedTier: tier,
        unitPrice: selectedPkg.pricePerKg,
        minimumQty: Number(svc.minimumQty),
        qty: reqItem.actualQty,
      });
      itemMeta.push({
        serviceId: svc.id,
        serviceName: svc.name,
        pricingUnit: "KG",
        speedTier: tier,
        turnaroundCode: selectedPkg.code,
        turnaroundName: selectedPkg.displayName,
        turnaroundDurationLabel: selectedPkg.durationLabel,
        unitPrice: selectedPkg.pricePerKg,
        minimumQty: Number(svc.minimumQty),
        estimatedHours: pkgHours,
        actualQty: reqItem.actualQty,
        careNote: reqItem.careNote?.trim() || undefined,
      });
      continue;
    }

    const useExpress =
      reqItem.speedTier === "EXPRESS" &&
      svc.expressAvailable &&
      svc.expressPriceAmount != null;
    const unitPrice = useExpress ? svc.expressPriceAmount! : svc.priceAmount;
    const estimatedHours =
      useExpress && svc.expressHours ? svc.expressHours : svc.estimatedHours;
    const minimumQty = Number(svc.minimumQty);

    pricingLines.push({
      lineId: `walkin-${i}`,
      serviceId: svc.id,
      serviceName: svc.name,
      pricingUnit: svc.pricingUnit,
      speedTier: useExpress ? "EXPRESS" : "REGULAR",
      unitPrice,
      minimumQty,
      qty: reqItem.actualQty,
    });
    itemMeta.push({
      serviceId: svc.id,
      serviceName: svc.name,
      pricingUnit: svc.pricingUnit,
      speedTier: useExpress ? "EXPRESS" : "REGULAR",
      turnaroundCode: null,
      turnaroundName: null,
      turnaroundDurationLabel: null,
      unitPrice,
      minimumQty,
      estimatedHours,
      actualQty: reqItem.actualQty,
      careNote: reqItem.careNote?.trim() || undefined,
    });
  }

  const calc = calculateOrderPricing({
    lines: pricingLines,
    fulfillmentMode: "SELF_DROPOFF",
    pickupFee: 0,
    deliveryFee: 0,
    extraFee: input.extraFeeAmount ?? 0,
    extraFeeNote: input.extraFeeNote,
  });

  const estimatedReadyAtStoreAt = selectedPkg
    ? computeEstimatedReadyAt({
      startAt: new Date(),
      durationUnit: selectedPkg.durationUnit,
      durationValue: selectedPkg.durationValue,
      schedule,
    })
    : new Date(
      Date.now() +
      Math.max(...itemMeta.map((m) => m.estimatedHours), 24) * 3600_000
    );
  const estimatedCompletionAt = estimatedReadyAtStoreAt;
  const rawToken = generateTrackingToken();
  const trackingTokenHash = hashTrackingToken(rawToken);
  const trackingTokenEnc = encryptTrackingToken(rawToken);

  const initialLaundryStatus: LaundryStatus = input.approveImmediatelyInStore
    ? "APPROVED"
    : "AWAITING_APPROVAL";
  const initialPaymentStatus: PaymentStatus = input.approveImmediatelyInStore
    ? input.paymentMethod === "CASH"
      ? "UNPAID_CASH"
      : "AWAITING_DIGITAL_PAYMENT"
    : "PENDING_APPROVAL";

  return prisma.$transaction(async (tx) => {
    let reservedProdSlot = null;
    if (selectedPkg && input.productionSlotId) {
      reservedProdSlot = await reserveProductionSlotAtomic(tx, {
        productionSlotId: input.productionSlotId,
        expectedPackageId: selectedPkg.id,
      });
    }

    const order = await tx.order.create({
      data: {
        orderNumber,
        customerId: null, // Tidak menautkan riwayat ke akun sebelum kepemilikan terverifikasi
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail: input.customerEmail?.trim() || null,
        sourceChannel: "WALK_IN_CASHIER",
        fulfillmentMode: "SELF_DROPOFF",
        paymentMethod: input.paymentMethod,
        laundryStatus: initialLaundryStatus,
        paymentStatus: initialPaymentStatus,
        fragrancePreference:
          input.fragrancePreference.trim() || "Tanpa pewangi",
        careNotes: input.careNotes?.trim() || null,
        pickupFeeSnapshot: 0,
        deliveryFeeSnapshot: 0,
        extraFeeAmount: calc.extraFee,
        extraFeeNote: calc.extraFeeNote,
        estimatedSubtotal: calc.subtotal,
        estimatedTotal: calc.total,
        finalSubtotal: calc.subtotal,
        finalTotal: calc.total,
        currentQuoteVersion: 1,
        approvedQuoteVersion: input.approveImmediatelyInStore ? 1 : null,
        turnaroundPackageId: selectedPkg?.id ?? null,
        turnaroundCodeSnapshot: selectedPkg?.code ?? null,
        turnaroundNameSnapshot: selectedPkg?.displayName ?? null,
        turnaroundDurationUnitSnapshot: selectedPkg?.durationUnit ?? null,
        turnaroundDurationValueSnapshot: selectedPkg?.durationValue ?? null,
        turnaroundPricePerKgSnapshot: selectedPkg?.pricePerKg ?? null,
        productionSlotId: reservedProdSlot?.id ?? null,
        estimatedReadyAtStoreAt,
        bagCount: Math.max(1, input.bagCount ?? 1),
        estimatedCompletionAt,
        trackingTokenHash,
        trackingTokenEnc,
        items: {
          create: itemMeta.map((m, idx) => ({
            serviceId: m.serviceId,
            serviceNameSnapshot: m.serviceName,
            pricingUnitSnapshot: m.pricingUnit,
            speedTier: m.speedTier,
            turnaroundCodeSnapshot: m.turnaroundCode ?? null,
            turnaroundNameSnapshot: m.turnaroundName ?? null,
            turnaroundDurationLabelSnapshot: m.turnaroundDurationLabel ?? null,
            unitPriceSnapshot: m.unitPrice,
            minimumQtySnapshot: m.minimumQty,
            estimatedHoursSnapshot: m.estimatedHours,
            estimatedQty: m.actualQty,
            actualQty: m.actualQty,
            estimatedLineTotal: calc.lines[idx]!.lineTotal,
            actualLineTotal: calc.lines[idx]!.lineTotal,
            careNote: m.careNote ?? null,
          })),
        },
        quoteVersions: {
          create: {
            versionNumber: 1,
            itemsSnapshotJson: JSON.stringify(calc),
            subtotalAmount: calc.subtotal,
            pickupFee: 0,
            deliveryFee: 0,
            extraFee: calc.extraFee,
            extraFeeNote: calc.extraFeeNote,
            totalAmount: calc.total,
            differenceAmount: 0,
            differenceExplanation:
              "Penimbangan langsung di kasir gerai saat penerimaan cucian.",
            status: input.approveImmediatelyInStore ? "APPROVED" : "PENDING",
            createdByUserId: admin.id,
            respondedAt: input.approveImmediatelyInStore ? new Date() : null,
            approvedByRole: input.approveImmediatelyInStore
              ? "ADMIN_IN_STORE"
              : null,
            approvedByUserId: input.approveImmediatelyInStore ? admin.id : null,
          },
        },
        statusEvents: {
          create: [
            {
              fromLaundryStatus: null,
              toLaundryStatus: "RECEIVED_AT_STORE",
              fromPaymentStatus: null,
              toPaymentStatus: "AWAITING_WEIGHING",
              publicMessage: "Cucian diterima di kasir gerai.",
              actorUserId: admin.id,
              actorName: admin.name,
            },
            {
              fromLaundryStatus: "RECEIVED_AT_STORE",
              toLaundryStatus: initialLaundryStatus,
              fromPaymentStatus: "AWAITING_WEIGHING",
              toPaymentStatus: initialPaymentStatus,
              publicMessage: input.approveImmediatelyInStore
                ? `Berat ditimbang di kasir dan tagihan Rp${calc.total.toLocaleString("id-ID")} disetujui langsung di gerai.`
                : `Berat ditimbang di kasir, menunggu persetujuan tagihan Rp${calc.total.toLocaleString("id-ID")}.`,
              actorUserId: admin.id,
              actorName: admin.name,
            },
          ],
        },
      },
      include: { items: true, quoteVersions: true },
    });

    if (reservedProdSlot) {
      await tx.productionSlotReservation.create({
        data: {
          productionSlotId: reservedProdSlot.id,
          orderId: order.id,
          status: "ACTIVE",
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorUserId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: "WALK_IN_ORDER_CREATED",
        entityType: "Order",
        entityId: order.id,
        summary: `Pesanan kasir ${order.orderNumber} dibuat untuk ${order.customerName} (Rp${calc.total})`,
      },
    });

    return order;
  });
}

export async function recordOrderWeighingAndQuote(params: {
  orderId: string;
  admin: AuthenticatedActor;
  expectedVersion?: number;
  items: Array<{ orderItemId: string; actualQty: number }>;
  extraFeeAmount?: number;
  extraFeeNote?: string | null;
  bagCount?: number;
  reasonNote?: string | null;
  weighingPhotoUrl?: string | null;
  approveInStoreNow?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { items: true, quoteVersions: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (
      params.expectedVersion != null &&
      order.version !== params.expectedVersion
    ) {
      throw new DomainError(
        "Pesanan baru saja diperbarui petugas lain. Muat ulang halaman sebelum menyimpan penimbangan.",
        { status: 409, code: "CONCURRENT_MODIFICATION" }
      );
    }

    const allowedForWeighing: LaundryStatus[] = [
      "RECEIVED_AT_STORE",
      "AWAITING_APPROVAL",
      "REVISION_REQUESTED",
    ];
    if (!allowedForWeighing.includes(order.laundryStatus)) {
      throw new DomainError(
        `Penimbangan tidak dapat dicatat pada status "${LAUNDRY_STATUS_LABELS[order.laundryStatus]}". Pastikan barang sudah diterima di gerai.`,
        { status: 400 }
      );
    }

    const qtyById = new Map(
      params.items.map((i) => [i.orderItemId, i.actualQty])
    );

    // Recompute original estimate from frozen snapshots on OrderItem
    const estimatedCalc: PricingCalculationResult = calculateOrderPricing({
      lines: order.items.map((item) => ({
        lineId: item.id,
        serviceId: item.serviceId,
        serviceName: item.serviceNameSnapshot,
        pricingUnit: item.pricingUnitSnapshot,
        speedTier: item.speedTier,
        unitPrice: item.unitPriceSnapshot,
        minimumQty: Number(item.minimumQtySnapshot),
        qty: Number(item.estimatedQty),
      })),
      fulfillmentMode: order.fulfillmentMode,
      pickupFee: order.pickupFeeSnapshot,
      deliveryFee: order.deliveryFeeSnapshot,
    });

    // Compute actual quote using the EXACT frozen tariff snapshot (immune to later catalog edits!)
    const actualCalc = calculateOrderPricing({
      lines: order.items.map((item) => {
        const nextQty = qtyById.get(item.id);
        if (nextQty == null || !Number.isFinite(nextQty) || nextQty <= 0) {
          throw new DomainError(
            `Masukkan berat/jumlah aktual valid untuk ${item.serviceNameSnapshot}.`,
            { status: 400 }
          );
        }
        return {
          lineId: item.id,
          serviceId: item.serviceId,
          serviceName: item.serviceNameSnapshot,
          pricingUnit: item.pricingUnitSnapshot,
          speedTier: item.speedTier,
          unitPrice: item.unitPriceSnapshot,
          minimumQty: Number(item.minimumQtySnapshot),
          qty: nextQty,
        };
      }),
      fulfillmentMode: order.fulfillmentMode,
      pickupFee: order.pickupFeeSnapshot,
      deliveryFee: order.deliveryFeeSnapshot,
      extraFee: params.extraFeeAmount ?? 0,
      extraFeeNote: params.extraFeeNote ?? null,
    });

    const { differenceAmount, explanation } = buildDifferenceExplanation({
      estimated: estimatedCalc,
      actual: actualCalc,
      customNote: params.reasonNote,
    });

    const nextQuoteVersion = order.currentQuoteVersion + 1;

    // Supersede any prior pending quote versions
    await tx.orderQuoteVersion.updateMany({
      where: { orderId: order.id, status: "PENDING" },
      data: { status: "SUPERSEDED" },
    });

    // Update each OrderItem actualQty & actualLineTotal
    for (const calcLine of actualCalc.lines) {
      await tx.orderItem.update({
        where: { id: calcLine.lineId },
        data: {
          actualQty: calcLine.rawQty,
          actualLineTotal: calcLine.lineTotal,
        },
      });
    }

    const approvedDirectly = Boolean(params.approveInStoreNow);
    const nextLaundryStatus: LaundryStatus = approvedDirectly
      ? "APPROVED"
      : "AWAITING_APPROVAL";
    const nextPaymentStatus: PaymentStatus = approvedDirectly
      ? order.paymentMethod === "CASH"
        ? "UNPAID_CASH"
        : "AWAITING_DIGITAL_PAYMENT"
      : "PENDING_APPROVAL";

    const cleanWeighingPhotoUrl =
      params.weighingPhotoUrl === undefined
        ? order.weighingPhotoUrl
        : params.weighingPhotoUrl?.trim() || null;

    const quote = await tx.orderQuoteVersion.create({
      data: {
        orderId: order.id,
        versionNumber: nextQuoteVersion,
        itemsSnapshotJson: JSON.stringify(actualCalc),
        subtotalAmount: actualCalc.subtotal,
        pickupFee: actualCalc.pickupFee,
        deliveryFee: actualCalc.deliveryFee,
        extraFee: actualCalc.extraFee,
        extraFeeNote: actualCalc.extraFeeNote,
        totalAmount: actualCalc.total,
        differenceAmount,
        differenceExplanation: explanation,
        weighingPhotoUrl: cleanWeighingPhotoUrl,
        status: approvedDirectly ? "APPROVED" : "PENDING",
        createdByUserId: params.admin.id,
        respondedAt: approvedDirectly ? new Date() : null,
        approvedByRole: approvedDirectly ? "ADMIN_IN_STORE" : null,
        approvedByUserId: approvedDirectly ? params.admin.id : null,
      },
    });

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        laundryStatus: nextLaundryStatus,
        paymentStatus: nextPaymentStatus,
        extraFeeAmount: actualCalc.extraFee,
        extraFeeNote: actualCalc.extraFeeNote,
        finalSubtotal: actualCalc.subtotal,
        finalTotal: actualCalc.total,
        currentQuoteVersion: nextQuoteVersion,
        approvedQuoteVersion: approvedDirectly ? nextQuoteVersion : null,
        bagCount: params.bagCount ? Math.max(1, params.bagCount) : order.bagCount,
        weighingPhotoUrl: cleanWeighingPhotoUrl,
        version: { increment: 1 },
      },
      include: { items: true, quoteVersions: { orderBy: { versionNumber: "desc" } } },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: nextLaundryStatus,
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: nextPaymentStatus,
        publicMessage: approvedDirectly
          ? `Hasil timbang v${nextQuoteVersion} sebesar Rp${actualCalc.total.toLocaleString("id-ID")} dicatat dan disetujui langsung di gerai (${params.admin.name}).`
          : `Hasil timbang v${nextQuoteVersion} selesai: tagihan final Rp${actualCalc.total.toLocaleString("id-ID")}. Menunggu persetujuan pelanggan.`,
        internalNote: explanation,
        actorUserId: params.admin.id,
        actorName: params.admin.name,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: params.admin.id,
        actorEmail: params.admin.email,
        actorRole: params.admin.role,
        action: "QUOTE_VERSION_CREATED",
        entityType: "Order",
        entityId: order.id,
        summary: `Penimbangan v${nextQuoteVersion} untuk ${order.orderNumber}: Rp${actualCalc.total}`,
        diffJson: JSON.stringify({
          versionNumber: nextQuoteVersion,
          estimatedTotal: order.estimatedTotal,
          finalTotal: actualCalc.total,
          differenceAmount,
          explanation,
        }),
      },
    });

    return { order: updatedOrder, quote };
  });
}

export async function respondToQuoteVersion(params: {
  orderId: string;
  quoteVersion: number;
  decision: "APPROVE" | "REQUEST_REVISION";
  note?: string | null;
  actor: AuthenticatedActor;
  inStoreApproval?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { quoteVersions: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }

    const isAdminInStore =
      params.actor.role === "ADMIN" && Boolean(params.inStoreApproval);
    if (!isAdminInStore && order.customerId !== params.actor.id) {
      throw new DomainError("Anda tidak berwenang merespons tagihan ini.", {
        status: 403,
      });
    }

    if (order.laundryStatus !== "AWAITING_APPROVAL") {
      throw new DomainError(
        `Tagihan tidak sedang menunggu persetujuan (status saat ini: ${LAUNDRY_STATUS_LABELS[order.laundryStatus]}).`,
        { status: 400 }
      );
    }

    // Reject stale quote version!
    if (params.quoteVersion !== order.currentQuoteVersion) {
      throw new DomainError(
        `Versi tagihan v${params.quoteVersion} sudah usang. Versi aktif saat ini adalah v${order.currentQuoteVersion}. Muat ulang halaman untuk meninjau nominal terbaru.`,
        { status: 409, code: "STALE_QUOTE_VERSION" }
      );
    }

    const targetQuote = order.quoteVersions.find(
      (q) => q.versionNumber === params.quoteVersion
    );
    if (!targetQuote || targetQuote.status !== "PENDING") {
      throw new DomainError("Versi penawaran tagihan tidak lagi berlaku.", {
        status: 409,
        code: "QUOTE_NOT_PENDING",
      });
    }

    if (params.decision === "APPROVE") {
      const nextPaymentStatus: PaymentStatus =
        order.paymentMethod === "CASH"
          ? "UNPAID_CASH"
          : "AWAITING_DIGITAL_PAYMENT";

      await tx.orderQuoteVersion.update({
        where: { id: targetQuote.id },
        data: {
          status: "APPROVED",
          respondedAt: new Date(),
          approvedByRole: isAdminInStore ? "ADMIN_IN_STORE" : "CUSTOMER",
          approvedByUserId: params.actor.id,
          customerResponseNote: params.note?.trim() || null,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          laundryStatus: "APPROVED",
          paymentStatus: nextPaymentStatus,
          approvedQuoteVersion: targetQuote.versionNumber,
          finalSubtotal: targetQuote.subtotalAmount,
          finalTotal: targetQuote.totalAmount,
          version: { increment: 1 },
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromLaundryStatus: order.laundryStatus,
          toLaundryStatus: "APPROVED",
          fromPaymentStatus: order.paymentStatus,
          toPaymentStatus: nextPaymentStatus,
          publicMessage: isAdminInStore
            ? `Tagihan v${targetQuote.versionNumber} (Rp${targetQuote.totalAmount.toLocaleString("id-ID")}) disetujui pelanggan secara langsung di gerai, dicatat oleh ${params.actor.name}.`
            : `Pelanggan menyetujui tagihan v${targetQuote.versionNumber} sebesar Rp${targetQuote.totalAmount.toLocaleString("id-ID")}.`,
          actorUserId: params.actor.id,
          actorName: params.actor.name,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: params.actor.id,
          actorEmail: params.actor.email,
          actorRole: params.actor.role,
          action: "QUOTE_APPROVED",
          entityType: "Order",
          entityId: order.id,
          summary: `Persetujuan tagihan v${targetQuote.versionNumber} (${order.orderNumber}, Rp${targetQuote.totalAmount})`,
        },
      });

      return updatedOrder;
    } else {
      const reason = params.note?.trim();
      if (!reason) {
        throw new DomainError(
          "Tuliskan alasan singkat agar gerai dapat memeriksa dan mengirim revisi.",
          { status: 400 }
        );
      }

      await tx.orderQuoteVersion.update({
        where: { id: targetQuote.id },
        data: {
          status: "REVISION_REQUESTED",
          respondedAt: new Date(),
          customerResponseNote: reason,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          laundryStatus: "REVISION_REQUESTED",
          version: { increment: 1 },
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromLaundryStatus: order.laundryStatus,
          toLaundryStatus: "REVISION_REQUESTED",
          fromPaymentStatus: order.paymentStatus,
          toPaymentStatus: order.paymentStatus,
          publicMessage: `Pelanggan meminta koreksi tagihan v${targetQuote.versionNumber}: "${reason}". Proses cuci ditahan sampai tagihan disepakati.`,
          actorUserId: params.actor.id,
          actorName: params.actor.name,
        },
      });

      return updatedOrder;
    }
  });
}

export async function advanceOrderOperationalStage(params: {
  orderId: string;
  admin: AuthenticatedActor;
  targetStatus: LaundryStatus;
  expectedVersion?: number;
  courierName?: string | null;
  handedOverTo?: string | null;
  estimatedCompletionAt?: Date | null;
  deliverySlotId?: string | null;
  note?: string | null;
  productionStartedAtOverride?: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { trips: true, slotReservations: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (
      params.expectedVersion != null &&
      order.version !== params.expectedVersion
    ) {
      throw new DomainError(
        "Pesanan telah diubah oleh petugas lain. Muat ulang halaman sebelum melanjutkan.",
        { status: 409, code: "CONCURRENT_MODIFICATION" }
      );
    }

    assertLaundryTransition(order.laundryStatus, params.targetStatus);

    if (params.targetStatus === "IN_PROCESS") {
      const check = canStartWashing({
        laundryStatus: order.laundryStatus,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
      });
      if (!check.ok) {
        throw new DomainError(check.reason!, {
          status: 400,
          code: "PAYMENT_REQUIRED_BEFORE_WASH",
        });
      }
    }

    if (
      params.targetStatus === "READY_FOR_DELIVERY" &&
      order.fulfillmentMode !== "PICKUP_DELIVERY"
    ) {
      throw new DomainError(
        "Pesanan jalur gerai harus ditandai Siap diambil, bukan Siap diantar.",
        { status: 400 }
      );
    }

    if (
      params.targetStatus === "READY_FOR_PICKUP" &&
      order.fulfillmentMode !== "SELF_DROPOFF"
    ) {
      throw new DomainError(
        "Pesanan antar-jemput harus ditandai Siap diantar.",
        { status: 400 }
      );
    }

    if (params.targetStatus === "COMPLETED") {
      if (!isPaymentSettled(order.paymentStatus)) {
        throw new DomainError(
          "Pesanan baru dapat ditutup Selesai setelah tagihan lunas (tunai diterima atau pembayaran digital terverifikasi).",
          { status: 400, code: "UNPAID_CANNOT_COMPLETE" }
        );
      }
      if (!params.handedOverTo?.trim()) {
        throw new DomainError(
          "Catat nama penerima saat serah terima cucian.",
          { status: 400 }
        );
      }
    }

    let nextPaymentStatus = order.paymentStatus;
    let publicMessage = `Status pesanan diperbarui ke ${LAUNDRY_STATUS_LABELS[params.targetStatus]}.`;

    const pickupTrip = order.trips.find((t) => t.tripType === "PICKUP");
    const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");

    if (params.targetStatus === "PICKUP_CONFIRMED" && pickupTrip) {
      await tx.orderTrip.update({
        where: { id: pickupTrip.id },
        data: {
          status: "CONFIRMED",
          courierName: params.courierName?.trim() || pickupTrip.courierName,
        },
      });
      publicMessage = `Jadwal penjemputan dikonfirmasi${params.courierName?.trim() ? ` (petugas: ${params.courierName.trim()})` : ""}.`;
    }

    if (params.targetStatus === "PICKED_UP" && pickupTrip) {
      await tx.orderTrip.update({
        where: { id: pickupTrip.id },
        data: {
          status: "IN_TRANSIT",
          courierName: params.courierName?.trim() || pickupTrip.courierName,
        },
      });
      publicMessage = "Cucian telah dijemput kurir menuju gerai.";
    }

    if (params.targetStatus === "RECEIVED_AT_STORE") {
      nextPaymentStatus = "AWAITING_WEIGHING";
      if (pickupTrip && pickupTrip.status !== "COMPLETED") {
        await tx.orderTrip.update({
          where: { id: pickupTrip.id },
          data: { status: "COMPLETED", completedAt: new Date() },
        });
        await tx.slotReservation.updateMany({
          where: { orderId: order.id, tripId: pickupTrip.id, status: "ACTIVE" },
          data: { status: "COMPLETED" },
        });
      }
      publicMessage =
        "Cucian diterima di gerai dan sedang antre untuk ditimbang.";
    }

    let computedProductionStartedAt: Date | null = order.productionStartedAt;
    let computedReadyAtStoreAt: Date | null = order.estimatedReadyAtStoreAt;
    let computedEstCompletionAt: Date | null = order.estimatedCompletionAt;

    if (params.targetStatus === "IN_PROCESS") {
      const actualStart = params.productionStartedAtOverride ?? new Date();
      computedProductionStartedAt = actualStart;
      const schedule = await getStoreScheduleContext(tx);

      if (
        order.turnaroundDurationUnitSnapshot &&
        order.turnaroundDurationValueSnapshot
      ) {
        computedReadyAtStoreAt = computeEstimatedReadyAt({
          startAt: actualStart,
          durationUnit:
            order.turnaroundDurationUnitSnapshot === "HOURS" ? "HOURS" : "DAYS",
          durationValue: order.turnaroundDurationValueSnapshot,
          schedule,
        });
        computedEstCompletionAt = computedReadyAtStoreAt;
      }

      const readyStr = computedReadyAtStoreAt
        ? new Intl.DateTimeFormat("id-ID", {
          timeZone: schedule.timezone,
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(computedReadyAtStoreAt)
        : null;

      publicMessage = readyStr
        ? `Cucian mulai diproses${order.turnaroundNameSnapshot ? ` (${order.turnaroundNameSnapshot})` : ""}. Perkiraan siap di gerai: ${readyStr}.`
        : "Cucian sedang dalam proses pencucian dan perawatan.";
    }

    if (
      params.targetStatus === "READY_FOR_DELIVERY" &&
      deliveryTrip &&
      params.deliverySlotId &&
      order.zoneId
    ) {
      // Reserve delivery slot atomically when scheduling delivery
      const reservedSlot = await reserveSlotAtomic(tx, {
        slotId: params.deliverySlotId,
        expectedZoneId: order.zoneId,
        expectedTripType: "DELIVERY",
      });

      // Release prior delivery slot if rescheduling
      const priorRes = order.slotReservations.find(
        (r) => r.tripId === deliveryTrip.id && r.status === "ACTIVE"
      );
      if (priorRes) {
        await releaseSlotReservationAtomic(tx, priorRes.id);
      }

      await tx.orderTrip.update({
        where: { id: deliveryTrip.id },
        data: {
          status: "SCHEDULED",
          slotId: reservedSlot.id,
          scheduledDate: reservedSlot.slotDate,
          windowStart: reservedSlot.startTime,
          windowEnd: reservedSlot.endTime,
          courierName: params.courierName?.trim() || deliveryTrip.courierName,
        },
      });

      await tx.slotReservation.create({
        data: {
          slotId: reservedSlot.id,
          orderId: order.id,
          tripId: deliveryTrip.id,
          status: "ACTIVE",
        },
      });

      publicMessage = `Cucian siap diantar pada ${reservedSlot.slotDate} (${reservedSlot.startTime}–${reservedSlot.endTime}).`;
    } else if (params.targetStatus === "READY_FOR_PICKUP") {
      publicMessage = "Cucian selesai diproses dan siap diambil di gerai.";
    } else if (params.targetStatus === "READY_FOR_DELIVERY") {
      publicMessage = "Cucian selesai diproses dan siap dijadwalkan untuk pengantaran.";
    }

    if (params.targetStatus === "OUT_FOR_DELIVERY" && deliveryTrip) {
      await tx.orderTrip.update({
        where: { id: deliveryTrip.id },
        data: {
          status: "IN_TRANSIT",
          courierName: params.courierName?.trim() || deliveryTrip.courierName,
        },
      });
      publicMessage = `Cucian sedang dalam perjalanan pengantaran${params.courierName?.trim() ? ` oleh ${params.courierName.trim()}` : ""}.`;
    }

    if (params.targetStatus === "COMPLETED") {
      if (deliveryTrip && deliveryTrip.status !== "COMPLETED") {
        await tx.orderTrip.update({
          where: { id: deliveryTrip.id },
          data: {
            status: "COMPLETED",
            recipientName: params.handedOverTo!.trim(),
            completedAt: new Date(),
          },
        });
        await tx.tripAttempt.create({
          data: {
            tripId: deliveryTrip.id,
            attemptNumber:
              (await tx.tripAttempt.count({
                where: { tripId: deliveryTrip.id },
              })) + 1,
            outcome: "SUCCESS",
            courierName:
              params.courierName?.trim() || deliveryTrip.courierName || null,
            recipientName: params.handedOverTo!.trim(),
            note: params.note?.trim() || "Diterima dengan baik.",
            recordedByUserId: params.admin.id,
          },
        });
        await tx.slotReservation.updateMany({
          where: {
            orderId: order.id,
            tripId: deliveryTrip.id,
            status: "ACTIVE",
          },
          data: { status: "COMPLETED" },
        });
      }
      publicMessage = `Cucian telah diserahkan kepada ${params.handedOverTo!.trim()} dan pesanan selesai.`;
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        laundryStatus: params.targetStatus,
        paymentStatus: nextPaymentStatus,
        productionStartedAt: computedProductionStartedAt,
        estimatedReadyAtStoreAt: computedReadyAtStoreAt,
        estimatedCompletionAt:
          params.estimatedCompletionAt !== undefined
            ? params.estimatedCompletionAt
            : computedEstCompletionAt,
        handedOverTo:
          params.targetStatus === "COMPLETED"
            ? params.handedOverTo!.trim()
            : order.handedOverTo,
        handedOverAt:
          params.targetStatus === "COMPLETED" ? new Date() : order.handedOverAt,
        version: { increment: 1 },
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: params.targetStatus,
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: nextPaymentStatus,
        publicMessage,
        internalNote: params.note?.trim() || null,
        actorUserId: params.admin.id,
        actorName: params.admin.name,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: params.admin.id,
        actorEmail: params.admin.email,
        actorRole: params.admin.role,
        action: "ORDER_STAGE_ADVANCED",
        entityType: "Order",
        entityId: order.id,
        summary: `${order.orderNumber}: ${order.laundryStatus} → ${params.targetStatus}`,
      },
    });

    return updatedOrder;
  });
}

export async function recordFailedDeliveryAndReschedule(params: {
  orderId: string;
  admin: AuthenticatedActor;
  reason: string;
  courierName?: string | null;
  newDeliverySlotId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { trips: true, slotReservations: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");
    if (!deliveryTrip) {
      throw new DomainError("Pesanan ini tidak memiliki perjalanan pengantaran.", {
        status: 400,
      });
    }
    if (
      order.laundryStatus !== "OUT_FOR_DELIVERY" &&
      order.laundryStatus !== "READY_FOR_DELIVERY"
    ) {
      throw new DomainError(
        "Gagal antar hanya dapat dicatat saat pesanan siap atau sedang dalam pengantaran.",
        { status: 400 }
      );
    }

    const attemptNumber =
      (await tx.tripAttempt.count({ where: { tripId: deliveryTrip.id } })) + 1;

    await tx.tripAttempt.create({
      data: {
        tripId: deliveryTrip.id,
        attemptNumber,
        outcome: "RECIPIENT_NOT_FOUND",
        courierName:
          params.courierName?.trim() || deliveryTrip.courierName || null,
        note: params.reason.trim(),
        recordedByUserId: params.admin.id,
      },
    });

    let msg = `Percobaan antar #${attemptNumber} gagal: ${params.reason.trim()}.`;

    // Release old active delivery slot if rescheduling or moving back to ready
    const oldRes = order.slotReservations.find(
      (r) => r.tripId === deliveryTrip.id && r.status === "ACTIVE"
    );

    if (params.newDeliverySlotId && order.zoneId) {
      const nextSlot = await reserveSlotAtomic(tx, {
        slotId: params.newDeliverySlotId,
        expectedZoneId: order.zoneId,
        expectedTripType: "DELIVERY",
      });
      if (oldRes) {
        await releaseSlotReservationAtomic(tx, oldRes.id);
      }
      await tx.orderTrip.update({
        where: { id: deliveryTrip.id },
        data: {
          status: "SCHEDULED",
          slotId: nextSlot.id,
          scheduledDate: nextSlot.slotDate,
          windowStart: nextSlot.startTime,
          windowEnd: nextSlot.endTime,
          courierName:
            params.courierName?.trim() || deliveryTrip.courierName || null,
          notes: params.reason.trim(),
        },
      });
      await tx.slotReservation.create({
        data: {
          slotId: nextSlot.id,
          orderId: order.id,
          tripId: deliveryTrip.id,
          status: "ACTIVE",
        },
      });
      msg += ` Dijadwalkan ulang ke ${nextSlot.slotDate} (${nextSlot.startTime}–${nextSlot.endTime}).`;
    } else {
      if (oldRes) {
        await releaseSlotReservationAtomic(tx, oldRes.id);
      }
      await tx.orderTrip.update({
        where: { id: deliveryTrip.id },
        data: {
          status: "FAILED_ATTEMPT",
          notes: params.reason.trim(),
        },
      });
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        laundryStatus: "READY_FOR_DELIVERY",
        version: { increment: 1 },
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: "READY_FOR_DELIVERY",
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: order.paymentStatus,
        publicMessage: msg,
        actorUserId: params.admin.id,
        actorName: params.admin.name,
      },
    });

    return updatedOrder;
  });
}

export async function rescheduleOrderSlotAtomic(params: {
  orderId: string;
  tripType: "PICKUP" | "DELIVERY";
  newSlotId: string;
  actor: AuthenticatedActor;
  courierName?: string | null;
  note?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { trips: true, slotReservations: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (params.actor.role !== "ADMIN" && order.customerId !== params.actor.id) {
      throw new DomainError("Anda tidak berwenang mengubah jadwal pesanan ini.", {
        status: 403,
      });
    }
    if (!order.zoneId) {
      throw new DomainError("Pesanan ini bukan layanan antar-jemput.", {
        status: 400,
      });
    }
    if (
      params.tripType === "PICKUP" &&
      !canCustomerCancelOrReschedule(order.laundryStatus)
    ) {
      throw new DomainError(
        "Jadwal penjemputan tidak dapat diubah setelah barang dijemput atau diterima.",
        { status: 400 }
      );
    }

    const trip = order.trips.find((t) => t.tripType === params.tripType);
    if (!trip) {
      throw new DomainError("Data perjalanan tidak ditemukan.", { status: 404 });
    }

    // Reserve NEW slot FIRST so old slot is kept intact if new slot is full!
    const newSlot = await reserveSlotAtomic(tx, {
      slotId: params.newSlotId,
      expectedZoneId: order.zoneId,
      expectedTripType: params.tripType,
    });

    // Release OLD reservation AFTER securing new slot
    const oldRes = order.slotReservations.find(
      (r) => r.tripId === trip.id && r.status === "ACTIVE"
    );
    if (oldRes) {
      await releaseSlotReservationAtomic(tx, oldRes.id);
    }

    await tx.orderTrip.update({
      where: { id: trip.id },
      data: {
        status: "SCHEDULED",
        slotId: newSlot.id,
        scheduledDate: newSlot.slotDate,
        windowStart: newSlot.startTime,
        windowEnd: newSlot.endTime,
        courierName:
          params.courierName !== undefined
            ? params.courierName?.trim() || null
            : trip.courierName,
        notes: params.note?.trim() || trip.notes,
      },
    });

    await tx.slotReservation.create({
      data: {
        slotId: newSlot.id,
        orderId: order.id,
        tripId: trip.id,
        status: "ACTIVE",
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: order.laundryStatus,
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: order.paymentStatus,
        publicMessage: `Jadwal ${params.tripType === "PICKUP" ? "penjemputan" : "pengantaran"} diperbarui ke ${newSlot.slotDate} (${newSlot.startTime}–${newSlot.endTime}).`,
        actorUserId: params.actor.id,
        actorName: params.actor.name,
      },
    });

    return {
      tripId: trip.id,
      scheduledDate: newSlot.slotDate,
      windowStart: newSlot.startTime,
      windowEnd: newSlot.endTime,
    };
  });
}

export async function cancelOrderBeforePickup(params: {
  orderId: string;
  actor: AuthenticatedActor;
  reason?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: {
        trips: true,
        slotReservations: true,
        productionSlotReservations: true,
      },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (params.actor.role !== "ADMIN" && order.customerId !== params.actor.id) {
      throw new DomainError("Anda tidak berwenang membatalkan pesanan ini.", {
        status: 403,
      });
    }
    if (!canCustomerCancelOrReschedule(order.laundryStatus)) {
      throw new DomainError(
        "Pesanan tidak dapat dibatalkan setelah barang dijemput atau diterima di gerai.",
        { status: 400 }
      );
    }

    for (const res of order.slotReservations) {
      if (res.status === "ACTIVE") {
        await releaseSlotReservationAtomic(tx, res.id);
      }
    }
    for (const pres of order.productionSlotReservations) {
      if (pres.status === "ACTIVE") {
        await releaseProductionSlotReservationAtomic(tx, pres.id);
      }
    }

    await tx.orderTrip.updateMany({
      where: { orderId: order.id },
      data: { status: "CANCELLED" },
    });

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        laundryStatus: "CANCELLED",
        paymentStatus: "VOID",
        version: { increment: 1 },
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: "CANCELLED",
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: "VOID",
        publicMessage: `Pesanan dibatalkan sebelum barang diterima${params.reason?.trim() ? ` (${params.reason.trim()})` : ""}. Slot jadwal dilepas kembali.`,
        actorUserId: params.actor.id,
        actorName: params.actor.name,
      },
    });

    return updated;
  });
}

export async function returnUnprocessedOrder(params: {
  orderId: string;
  admin: AuthenticatedActor;
  handedOverTo: string;
  reason: string;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { slotReservations: true, productionSlotReservations: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    const allowed: LaundryStatus[] = [
      "RECEIVED_AT_STORE",
      "AWAITING_APPROVAL",
      "REVISION_REQUESTED",
      "APPROVED",
    ];
    if (!allowed.includes(order.laundryStatus)) {
      throw new DomainError(
        "Pengembalian tanpa proses hanya berlaku sebelum cucian mulai dicuci.",
        { status: 400 }
      );
    }

    for (const res of order.slotReservations) {
      if (res.status === "ACTIVE") {
        await releaseSlotReservationAtomic(tx, res.id);
      }
    }
    for (const pres of order.productionSlotReservations) {
      if (pres.status === "ACTIVE") {
        await releaseProductionSlotReservationAtomic(tx, pres.id);
      }
    }

    await tx.orderQuoteVersion.updateMany({
      where: { orderId: order.id, status: "PENDING" },
      data: { status: "REJECTED_RETURN" },
    });

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        laundryStatus: "RETURNED_UNPROCESSED",
        paymentStatus: "VOID",
        finalTotal: 0,
        handedOverTo: params.handedOverTo.trim(),
        handedOverAt: new Date(),
        version: { increment: 1 },
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: "RETURNED_UNPROCESSED",
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: "VOID",
        publicMessage: `Cucian dikembalikan tanpa diproses kepada ${params.handedOverTo.trim()} tanpa biaya (${params.reason.trim()}).`,
        actorUserId: params.admin.id,
        actorName: params.admin.name,
      },
    });

    return updated;
  });
}

export async function recordCashPayment(params: {
  orderId: string;
  admin: AuthenticatedActor;
  cashTendered: number;
  handoverChannel: "STORE_COUNTER" | "COURIER_DELIVERY";
  handedOverTo?: string | null;
  completeOrderNow?: boolean;
  note?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { cashReceipt: true, trips: true, slotReservations: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (order.paymentMethod !== "CASH") {
      throw new DomainError(
        "Aksi Terima tunai hanya tersedia untuk pesanan dengan metode Bayar di tempat.",
        { status: 400 }
      );
    }
    if (order.approvedQuoteVersion == null || order.finalTotal == null) {
      throw new DomainError(
        "Tagihan final harus disetujui terlebih dahulu sebelum menerima pembayaran tunai.",
        { status: 400 }
      );
    }
    if (order.cashReceipt || order.paymentStatus === "PAID_CASH") {
      // Idempotent guard: never record cash twice!
      throw new DomainError("Penerimaan tunai untuk pesanan ini sudah tercatat.", {
        status: 409,
        code: "CASH_ALREADY_RECORDED",
      });
    }
    if (order.paymentStatus !== "UNPAID_CASH") {
      throw new DomainError(
        "Tagihan tunai tidak dalam status terutang yang dapat dibayar.",
        { status: 400 }
      );
    }

    const billAmount = order.finalTotal;
    const cashTendered = Math.round(params.cashTendered);
    if (!Number.isFinite(cashTendered) || cashTendered < billAmount) {
      throw new DomainError(
        `Nominal uang diterima minimal sebesar tagihan Rp${billAmount.toLocaleString("id-ID")}.`,
        { status: 400 }
      );
    }
    const changeAmount = cashTendered - billAmount;

    const receipt = await tx.cashReceipt.create({
      data: {
        orderId: order.id,
        quoteVersion: order.approvedQuoteVersion,
        billAmount,
        cashTendered,
        changeAmount,
        handoverChannel: params.handoverChannel,
        receivedByUserId: params.admin.id,
        receivedByName: params.admin.name,
        note: params.note?.trim() || null,
      },
    });

    const canComplete =
      Boolean(params.completeOrderNow) &&
      Boolean(params.handedOverTo?.trim()) &&
      (order.laundryStatus === "READY_FOR_PICKUP" ||
        order.laundryStatus === "OUT_FOR_DELIVERY");

    const nextLaundryStatus: LaundryStatus = canComplete
      ? "COMPLETED"
      : order.laundryStatus;

    if (canComplete) {
      const deliveryTrip = order.trips.find((t) => t.tripType === "DELIVERY");
      if (deliveryTrip && deliveryTrip.status !== "COMPLETED") {
        await tx.orderTrip.update({
          where: { id: deliveryTrip.id },
          data: {
            status: "COMPLETED",
            recipientName: params.handedOverTo!.trim(),
            completedAt: new Date(),
          },
        });
        await tx.slotReservation.updateMany({
          where: {
            orderId: order.id,
            tripId: deliveryTrip.id,
            status: "ACTIVE",
          },
          data: { status: "COMPLETED" },
        });
      }
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID_CASH",
        laundryStatus: nextLaundryStatus,
        handedOverTo: canComplete
          ? params.handedOverTo!.trim()
          : order.handedOverTo,
        handedOverAt: canComplete ? new Date() : order.handedOverAt,
        version: { increment: 1 },
      },
    });

    const channelLabel =
      params.handoverChannel === "COURIER_DELIVERY"
        ? "saat pengantaran kurir"
        : "di kasir gerai";

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: nextLaundryStatus,
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: "PAID_CASH",
        publicMessage: `Pembayaran tunai Rp${billAmount.toLocaleString("id-ID")} diterima ${channelLabel} oleh ${params.admin.name}${changeAmount > 0 ? ` (kembalian Rp${changeAmount.toLocaleString("id-ID")})` : ""}${canComplete ? ` dan cucian diserahkan kepada ${params.handedOverTo!.trim()}.` : "."}`,
        actorUserId: params.admin.id,
        actorName: params.admin.name,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: params.admin.id,
        actorEmail: params.admin.email,
        actorRole: params.admin.role,
        action: "CASH_RECEIPT_RECORDED",
        entityType: "CashReceipt",
        entityId: receipt.id,
        summary: `Penerimaan tunai ${order.orderNumber}: tagihan Rp${billAmount}, bayar Rp${cashTendered}, kembali Rp${changeAmount}`,
      },
    });

    return { order: updatedOrder, receipt };
  });
}

export async function switchDigitalOrderToCash(params: {
  orderId: string;
  actor: AuthenticatedActor;
}) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { paymentAttempts: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (params.actor.role !== "ADMIN" && order.customerId !== params.actor.id) {
      throw new DomainError("Anda tidak berwenang mengubah metode pembayaran.", {
        status: 403,
      });
    }
    if (order.paymentMethod !== "DIGITAL") {
      throw new DomainError("Pesanan sudah menggunakan metode tunai.", {
        status: 400,
      });
    }
    if (order.paymentStatus === "PAID_DIGITAL") {
      throw new DomainError("Pesanan sudah lunas secara digital.", {
        status: 400,
      });
    }

    // Must ensure NO active non-terminal digital attempt exists!
    const nonTerminal = order.paymentAttempts.find(
      (a) => !isAttemptTerminal(a.status)
    );
    if (nonTerminal) {
      throw new DomainError(
        "Masih ada tautan pembayaran digital yang aktif atau belum pasti. Periksa status transaksi terlebih dahulu hingga berstatus kedaluwarsa/dibatalkan sebelum beralih ke tunai.",
        { status: 409, code: "ACTIVE_DIGITAL_ATTEMPT_EXISTS" }
      );
    }

    const nextPaymentStatus: PaymentStatus =
      order.approvedQuoteVersion != null
        ? "UNPAID_CASH"
        : order.paymentStatus;

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        paymentMethod: "CASH",
        paymentStatus: nextPaymentStatus,
        version: { increment: 1 },
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromLaundryStatus: order.laundryStatus,
        toLaundryStatus: order.laundryStatus,
        fromPaymentStatus: order.paymentStatus,
        toPaymentStatus: nextPaymentStatus,
        publicMessage: "Metode pembayaran dialihkan ke Bayar di tempat (tunai).",
        actorUserId: params.actor.id,
        actorName: params.actor.name,
      },
    });

    return updated;
  });
}

export async function recordPaymentCorrection(params: {
  orderId: string;
  admin: AuthenticatedActor;
  correctionType: "REFUND" | "REVERSAL" | "DISCREPANCY" | "MANUAL_ADJUSTMENT";
  amount: number;
  reason: string;
  paymentAttemptId?: string | null;
}) {
  const order = await prisma.order.findUnique({ where: { id: params.orderId } });
  if (!order) {
    throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
  }
  if (!params.reason.trim()) {
    throw new DomainError("Alasan koreksi dana wajib diisi.", { status: 400 });
  }

  return prisma.$transaction(async (tx) => {
    const correction = await tx.paymentCorrection.create({
      data: {
        orderId: order.id,
        paymentAttemptId: params.paymentAttemptId || null,
        correctionType: params.correctionType,
        amount: Math.round(params.amount),
        reason: params.reason.trim(),
        recordedByUserId: params.admin.id,
        recordedByName: params.admin.name,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: "REFUNDED_OR_ADJUSTED" },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: params.admin.id,
        actorEmail: params.admin.email,
        actorRole: params.admin.role,
        action: "PAYMENT_CORRECTION_RECORDED",
        entityType: "PaymentCorrection",
        entityId: correction.id,
        summary: `Koreksi dana ${params.correctionType} Rp${correction.amount} pada ${order.orderNumber}`,
      },
    });

    return correction;
  });
}

export { findAlternativeSlots, getReadyStatusForMode };
