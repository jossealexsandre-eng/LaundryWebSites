import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, DomainError } from "@/lib/auth-guard";
import { reconcileMidtransAttempt } from "@/lib/domain/midtrans";

/**
 * External HTTPS webhook endpoint for Midtrans notifications.
 * Verifies signature_key, then fetches authoritative transaction status via
 * Midtrans Get Transaction Status API before mutating local payment state.
 */
export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json().catch(() => null)) as {
      order_id?: string;
      status_code?: string;
      gross_amount?: string;
      signature_key?: string;
      transaction_status?: string;
      transaction_id?: string;
    } | null;

    if (!payload?.order_id) {
      throw new DomainError("Payload notifikasi Midtrans tidak valid.", {
        status: 400,
      });
    }

    const result = await reconcileMidtransAttempt({
      merchantReference: payload.order_id,
      source: "WEBHOOK",
      webhookPayload: payload,
    });

    return NextResponse.json({
      received: true,
      outcome: result.outcome,
      orderPaymentStatus: result.orderPaymentStatus,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
