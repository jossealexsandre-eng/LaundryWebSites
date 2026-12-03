import { NextRequest, NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { reconcileMidtransAttempt } from "@/lib/domain/midtrans";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;

    const ip = getClientIpFromHeaders(request.headers);
    const limit = checkRateLimit({
      key: `pay-sync:${actor.id}:${ip}`,
      limit: 12,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Pemeriksaan status terlalu sering. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        paymentAttempts: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (actor.role !== "ADMIN" && order.customerId !== actor.id) {
      throw new DomainError("Anda tidak berwenang memeriksa pesanan ini.", {
        status: 403,
      });
    }

    const latest = order.paymentAttempts[0];
    if (!latest) {
      throw new DomainError(
        "Belum ada percobaan pembayaran digital untuk pesanan ini.",
        { status: 400 }
      );
    }

    const result = await reconcileMidtransAttempt({
      merchantReference: latest.merchantReference,
      source: "MANUAL_SYNC",
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
