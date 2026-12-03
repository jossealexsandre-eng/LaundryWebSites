import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, DomainError } from "@/lib/auth-guard";
import { calculateOrderPricing } from "@/lib/domain/pricing";
import {
  checkTurnaroundAvailability,
  computeEstimatedReadyAt,
  getActiveTurnaroundPackages,
  getStoreScheduleContext,
} from "@/lib/domain/turnaround";
import { prisma } from "@/lib/prisma";

const calcSchema = z.object({
  fulfillmentMode: z.enum(["PICKUP_DELIVERY", "SELF_DROPOFF"]),
  zoneId: z.string().optional().nullable(),
  turnaroundPackageCode: z.string().optional().nullable(),
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1),
        speedTier: z.enum(["REGULAR", "EXPRESS"]).default("REGULAR"),
        qty: z.number().positive().max(500),
      })
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = calcSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Masukan kalkulator tidak valid.", { status: 400 });
    }

    const serviceIds = parsed.data.items.map((i) => i.serviceId);
    const [services, turnaroundPackages, schedule] = await Promise.all([
      prisma.laundryService.findMany({
        where: { id: { in: serviceIds }, isActive: true, archivedAt: null },
      }),
      getActiveTurnaroundPackages(),
      getStoreScheduleContext(),
    ]);
    const serviceMap = new Map(services.map((s) => [s.id, s]));

    const hasKgItems = parsed.data.items.some(
      (i) => serviceMap.get(i.serviceId)?.pricingUnit === "KG"
    );

    const selectedPkg = hasKgItems
      ? turnaroundPackages.find(
          (p) => p.code === parsed.data.turnaroundPackageCode
        ) ||
        turnaroundPackages.find((p) => p.isRecommended) ||
        turnaroundPackages[0] ||
        null
      : null;

    let maxItemHours = 24;
    const kgServiceIds: string[] = [];
    let totalRawKg = 0;

    const lines = parsed.data.items.map((item, idx) => {
      const svc = serviceMap.get(item.serviceId);
      if (!svc) {
        throw new DomainError("Layanan tidak ditemukan di katalog aktif.", {
          status: 400,
        });
      }
      if (svc.pricingUnit === "KG" && selectedPkg) {
        kgServiceIds.push(svc.id);
        totalRawKg += item.qty;
        return {
          lineId: `calc-${idx}`,
          serviceId: svc.id,
          serviceName: svc.name,
          pricingUnit: "KG" as const,
          speedTier:
            selectedPkg.group === "EXPRESS_HOURLY"
              ? ("EXPRESS" as const)
              : ("REGULAR" as const),
          unitPrice: selectedPkg.pricePerKg, // Tarif penuh per kg dari paket waktu pengerjaan
          minimumQty: Number(svc.minimumQty),
          qty: item.qty,
        };
      }

      // Layanan per potong tetap menggunakan tarif & durasi katalognya sendiri
      const isExpress =
        item.speedTier === "EXPRESS" &&
        svc.expressAvailable &&
        svc.expressPriceAmount != null;
      const hrs =
        isExpress && svc.expressHours ? svc.expressHours : svc.estimatedHours;
      if (hrs > maxItemHours) maxItemHours = hrs;

      return {
        lineId: `calc-${idx}`,
        serviceId: svc.id,
        serviceName: svc.name,
        pricingUnit: svc.pricingUnit,
        speedTier: isExpress ? ("EXPRESS" as const) : ("REGULAR" as const),
        unitPrice: isExpress ? svc.expressPriceAmount! : svc.priceAmount,
        minimumQty: Number(svc.minimumQty),
        qty: item.qty,
      };
    });

    let pickupFee = 0;
    let deliveryFee = 0;
    if (
      parsed.data.fulfillmentMode === "PICKUP_DELIVERY" &&
      parsed.data.zoneId
    ) {
      const zone = await prisma.serviceZone.findFirst({
        where: { id: parsed.data.zoneId, isActive: true },
      });
      if (zone) {
        pickupFee = zone.pickupFee;
        deliveryFee = zone.deliveryFee;
      }
    }

    const result = calculateOrderPricing({
      lines,
      fulfillmentMode: parsed.data.fulfillmentMode,
      pickupFee,
      deliveryFee,
    });

    const billableKg = result.kiloanGroups.reduce(
      (sum, g) => sum + g.billableQty,
      0
    );

    let estimatedReadyAt: string | null = null;
    let availability = null;

    if (selectedPkg) {
      availability = await checkTurnaroundAvailability({
        packageCode: selectedPkg.code,
        serviceIds: kgServiceIds,
        estimatedWeightKg: totalRawKg,
        billableWeightKg: billableKg || totalRawKg,
        requestedDate: parsed.data.requestedDate || undefined,
      });
      estimatedReadyAt =
        availability.estimatedReadyAt ||
        computeEstimatedReadyAt({
          startAt: new Date(),
          durationUnit: selectedPkg.durationUnit,
          durationValue: selectedPkg.durationValue,
          schedule,
        }).toISOString();
    } else {
      estimatedReadyAt = new Date(
        Date.now() + maxItemHours * 3600_000
      ).toISOString();
    }

    return NextResponse.json({
      ...result,
      turnaroundPackage: selectedPkg,
      estimatedReadyAt,
      timezone: schedule.timezone,
      availability,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
