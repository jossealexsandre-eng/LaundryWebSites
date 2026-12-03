import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, DomainError } from "@/lib/auth-guard";
import { hashTrackingToken } from "@/lib/crypto";
import {
  LAUNDRY_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/status";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const limit = checkRateLimit({
      key: `track:${ip}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak permintaan pelacakan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    const token = request.nextUrl.searchParams.get("token")?.trim();
    if (!token || token.length < 16) {
      throw new DomainError(
        "Token pelacakan tidak valid. Pindai QR pada nota atau masukkan tautan pelacakan lengkap.",
        { status: 400 }
      );
    }

    const tokenHash = hashTrackingToken(token);
    const [order, store] = await Promise.all([
      prisma.order.findUnique({
        where: { trackingTokenHash: tokenHash },
        select: {
          orderNumber: true,
          laundryStatus: true,
          paymentStatus: true,
          fulfillmentMode: true,
          turnaroundNameSnapshot: true,
          estimatedReadyAtStoreAt: true,
          estimatedCompletionAt: true,
          updatedAt: true,
          trips: {
            where: { tripType: "DELIVERY" },
            select: {
              scheduledDate: true,
              windowStart: true,
              windowEnd: true,
            },
          },
          statusEvents: {
            select: {
              toLaundryStatus: true,
              publicMessage: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: 15,
          },
        },
      }),
      prisma.storeSetting.findUnique({
        where: { id: "default" },
        select: { storeName: true, timezone: true },
      }),
    ]);

    if (!order) {
      throw new DomainError("Pesanan dengan token tersebut tidak ditemukan.", {
        status: 404,
      });
    }

    // Public tracking ONLY returns stage, update timestamps, and estimated completion — NEVER address, phone, private notes, or payment URLs!
    return NextResponse.json({
      storeName: store?.storeName || "Cleanly",
      timezone: store?.timezone || "Asia/Jakarta",
      orderNumber: order.orderNumber,
      fulfillmentMode: order.fulfillmentMode,
      turnaroundName: order.turnaroundNameSnapshot,
      laundryStatus: order.laundryStatus,
      laundryStatusLabel: LAUNDRY_STATUS_LABELS[order.laundryStatus],
      paymentStatus: order.paymentStatus,
      paymentStatusLabel: PAYMENT_STATUS_LABELS[order.paymentStatus],
      estimatedReadyAtStoreAt:
        order.estimatedReadyAtStoreAt ?? order.estimatedCompletionAt,
      estimatedCompletionAt: order.estimatedCompletionAt,
      deliveryWindow: order.trips[0]?.scheduledDate
        ? {
            scheduledDate: order.trips[0].scheduledDate,
            windowStart: order.trips[0].windowStart,
            windowEnd: order.trips[0].windowEnd,
          }
        : null,
      updatedAt: order.updatedAt,
      timeline: order.statusEvents.map((e) => ({
        stage: e.toLaundryStatus,
        message: e.publicMessage,
        at: e.createdAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
