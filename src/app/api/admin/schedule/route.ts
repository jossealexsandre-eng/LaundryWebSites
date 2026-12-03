import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, requireAdminActor } from "@/lib/auth-guard";
import { getStoreDateKey } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    await requireAdminActor();
    const setting = await prisma.storeSetting.findUnique({
      where: { id: "default" },
    });
    const timezone = setting?.timezone || "Asia/Jakarta";
    const dateKey =
      request.nextUrl.searchParams.get("date")?.trim() ||
      getStoreDateKey(new Date(), timezone);
    const zoneId = request.nextUrl.searchParams.get("zoneId")?.trim() || undefined;
    const tripType = request.nextUrl.searchParams.get("tripType")?.trim() || undefined;

    const [slots, trips, zones] = await Promise.all([
      prisma.scheduleSlot.findMany({
        where: {
          slotDate: dateKey,
          ...(zoneId ? { zoneId } : {}),
          ...(tripType === "PICKUP" || tripType === "DELIVERY"
            ? { tripType }
            : {}),
        },
        include: { zone: true },
        orderBy: [{ startTime: "asc" }, { tripType: "asc" }],
      }),
      prisma.orderTrip.findMany({
        where: {
          scheduledDate: dateKey,
          status: { not: "CANCELLED" },
          ...(zoneId ? { order: { zoneId } } : {}),
          ...(tripType === "PICKUP" || tripType === "DELIVERY"
            ? { tripType }
            : {}),
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              customerName: true,
              customerPhone: true,
              laundryStatus: true,
              paymentMethod: true,
              paymentStatus: true,
              finalTotal: true,
              estimatedTotal: true,
              bagCount: true,
              careNotes: true,
              zoneId: true,
            },
          },
          slot: true,
          attempts: { orderBy: { attemptNumber: "desc" } },
        },
        orderBy: [{ windowStart: "asc" }, { createdAt: "asc" }],
      }),
      prisma.serviceZone.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      dateKey,
      timezone,
      zones,
      slots,
      trips,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
