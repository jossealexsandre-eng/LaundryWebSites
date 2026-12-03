import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { apiErrorResponse, DomainError, requireActor } from "@/lib/auth-guard";
import { decryptTrackingToken } from "@/lib/crypto";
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
      select: { customerId: true, trackingTokenEnc: true },
    });
    if (!order) {
      throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
    }
    if (actor.role !== "ADMIN" && order.customerId !== actor.id) {
      throw new DomainError("Tidak berwenang.", { status: 403 });
    }

    const token = decryptTrackingToken(order.trackingTokenEnc);
    if (!token) {
      throw new DomainError("Token pelacakan tidak tersedia.", { status: 500 });
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3000";
    const trackUrl = `${appUrl}/lacak?token=${encodeURIComponent(token)}`;
    const svg = await QRCode.toString(trackUrl, {
      type: "svg",
      margin: 1,
      width: 160,
      color: { dark: "#2F4156", light: "#FFFFFF" },
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
