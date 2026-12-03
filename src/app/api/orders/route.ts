import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { createOnlineOrder } from "@/lib/domain/orders";
import { getStoreDateKey, getStoreDayUtcRange } from "@/lib/format";
import { prisma } from "@/lib/prisma";

const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().max(120).optional(),
  fulfillmentMode: z.enum(["PICKUP_DELIVERY", "SELF_DROPOFF"]),
  paymentMethod: z.enum(["DIGITAL", "CASH"]),
  turnaroundPackageCode: z.string().trim().max(40).optional(),
  productionSlotId: z.string().trim().max(80).optional(),
  productionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1),
        speedTier: z.enum(["REGULAR", "EXPRESS"]).default("REGULAR"),
        estimatedQty: z.number().positive().max(500),
        careNote: z.string().max(255).optional(),
      })
    )
    .min(1),
  fragrancePreference: z.string().trim().min(1).max(80).default("Tanpa pewangi"),
  careNotes: z.string().trim().max(1000).optional(),
  zoneId: z.string().optional(),
  slotId: z.string().optional(),
  addressLabel: z.string().trim().max(60).optional(),
  recipientName: z.string().trim().max(120).optional(),
  phone: z.string().trim().min(8).max(32),
  streetAddress: z.string().trim().max(500).optional(),
  kelurahan: z.string().trim().max(120).optional(),
  kecamatan: z.string().trim().max(120).optional(),
  postalCode: z.string().trim().max(16).optional(),
  addressNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const actor = await requireActor();
    const sp = request.nextUrl.searchParams;
    const scope = sp.get("scope");

    // Admin queue view
    if (actor.role === "ADMIN" && scope === "admin") {
      const q = sp.get("q")?.trim();
      const status = sp.get("status")?.trim();
      const paymentStatus = sp.get("paymentStatus")?.trim();
      const zoneId = sp.get("zoneId")?.trim();
      const dateKey = sp.get("date")?.trim();
      const queueFilter = sp.get("queue")?.trim();

      const setting = await prisma.storeSetting.findUnique({
        where: { id: "default" },
      });
      const timezone = setting?.timezone || "Asia/Jakarta";
      const todayKey = getStoreDateKey(new Date(), timezone);

      const where: Record<string, unknown> = {};
      if (q) {
        where.OR = [
          { orderNumber: { contains: q } },
          { customerName: { contains: q } },
          { customerPhone: { contains: q } },
        ];
      }
      if (status) {
        where.laundryStatus = status;
      }
      if (paymentStatus) {
        where.paymentStatus = paymentStatus;
      }
      if (zoneId) {
        where.zoneId = zoneId;
      }
      if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        const { startUtc, endUtc } = getStoreDayUtcRange(dateKey, timezone);
        where.createdAt = { gte: startUtc, lt: endUtc };
      }

      if (queueFilter === "pickup_today") {
        where.laundryStatus = { in: ["SUBMITTED", "PICKUP_CONFIRMED"] };
        where.trips = {
          some: { tripType: "PICKUP", scheduledDate: todayKey },
        };
      } else if (queueFilter === "awaiting_weigh") {
        where.laundryStatus = { in: ["RECEIVED_AT_STORE", "REVISION_REQUESTED"] };
      } else if (queueFilter === "awaiting_approval") {
        where.laundryStatus = "AWAITING_APPROVAL";
      } else if (queueFilter === "ready_handover") {
        where.laundryStatus = {
          in: ["READY_FOR_PICKUP", "READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"],
        };
      }

      const [
        orders,
        pickupTodayCount,
        awaitingWeighCount,
        awaitingApprovalCount,
        readyHandoverCount,
      ] = await Promise.all([
        prisma.order.findMany({
          where,
          include: {
            items: true,
            trips: true,
            cashReceipt: true,
            paymentAttempts: { orderBy: { createdAt: "desc" }, take: 2 },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.order.count({
          where: {
            laundryStatus: { in: ["SUBMITTED", "PICKUP_CONFIRMED"] },
            trips: { some: { tripType: "PICKUP", scheduledDate: todayKey } },
          },
        }),
        prisma.order.count({
          where: {
            laundryStatus: { in: ["RECEIVED_AT_STORE", "REVISION_REQUESTED"] },
          },
        }),
        prisma.order.count({
          where: { laundryStatus: "AWAITING_APPROVAL" },
        }),
        prisma.order.count({
          where: {
            laundryStatus: {
              in: ["READY_FOR_PICKUP", "READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"],
            },
          },
        }),
      ]);

      return NextResponse.json({
        orders,
        counts: {
          pickupToday: pickupTodayCount,
          awaitingWeigh: awaitingWeighCount,
          awaitingApproval: awaitingApprovalCount,
          readyHandover: readyHandoverCount,
        },
        todayKey,
      });
    }

    // Customer own orders ONLY
    const orders = await prisma.order.findMany({
      where: { customerId: actor.id },
      include: {
        items: true,
        trips: true,
        quoteVersions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ orders });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        parsed.error.issues[0]?.message || "Data pesanan belum lengkap atau tidak valid.",
        { status: 400 }
      );
    }

    const result = await createOnlineOrder(actor, parsed.data);
    return NextResponse.json(result, {
      status: result.deduplicated ? 200 : 201,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
