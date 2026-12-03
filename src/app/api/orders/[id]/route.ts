import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, DomainError, requireActor } from "@/lib/auth-guard";
import { decryptTrackingToken } from "@/lib/crypto";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireActor();
    const { id } = await context.params;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            service: {
              select: { id: true, name: true, isActive: true, archivedAt: true },
            },
          },
        },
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
    });

    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }

    // Strict ownership enforcement!
    if (actor.role !== "ADMIN" && order.customerId !== actor.id) {
      throw new DomainError("Anda tidak berwenang mengakses pesanan ini.", {
        status: 403,
      });
    }

    const trackingToken = decryptTrackingToken(order.trackingTokenEnc);
    const midtrans = getMidtransConfig();

    return NextResponse.json({
      order: {
        ...order,
        items: order.items.map((i) => ({
          ...i,
          minimumQtySnapshot: Number(i.minimumQtySnapshot),
          estimatedQty: Number(i.estimatedQty),
          actualQty: i.actualQty != null ? Number(i.actualQty) : null,
        })),
        trackingToken,
        trackingTokenEnc: undefined,
      },
      digitalConfigured: midtrans.configured,
      digitalEnvironment: midtrans.environment,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
