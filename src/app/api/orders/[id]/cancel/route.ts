import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  requireActor,
} from "@/lib/auth-guard";
import { cancelOrderBeforePickup } from "@/lib/domain/orders";

const schema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = schema.safeParse(body);

    const order = await cancelOrderBeforePickup({
      orderId: id,
      actor,
      reason: parsed.success ? parsed.data.reason : undefined,
    });

    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
