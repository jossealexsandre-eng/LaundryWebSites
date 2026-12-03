import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { recordPaymentCorrection } from "@/lib/domain/orders";

const schema = z.object({
  correctionType: z.enum([
    "REFUND",
    "REVERSAL",
    "DISCREPANCY",
    "MANUAL_ADJUSTMENT",
  ]),
  amount: z.number().int().refine((v) => v !== 0, "Nominal tidak boleh 0"),
  reason: z.string().trim().min(3).max(500),
  paymentAttemptId: z.string().optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const admin = await requireAdminActor();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Data koreksi dana tidak valid.", { status: 400 });
    }

    const correction = await recordPaymentCorrection({
      orderId: id,
      admin,
      ...parsed.data,
    });

    return NextResponse.json({ correction }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
