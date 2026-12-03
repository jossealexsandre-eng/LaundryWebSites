import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { returnUnprocessedOrder } from "@/lib/domain/orders";

const schema = z.object({
  handedOverTo: z.string().trim().min(2).max(120),
  reason: z.string().trim().min(3).max(500),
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
      throw new DomainError(
        "Lengkapi nama penerima dan alasan pengembalian tanpa proses.",
        { status: 400 }
      );
    }

    const order = await returnUnprocessedOrder({
      orderId: id,
      admin,
      handedOverTo: parsed.data.handedOverTo,
      reason: parsed.data.reason,
    });

    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
