import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { recordFailedDeliveryAndReschedule } from "@/lib/domain/orders";

const schema = z.object({
  reason: z.string().trim().min(3).max(500),
  courierName: z.string().trim().max(120).optional().nullable(),
  newDeliverySlotId: z.string().trim().optional().nullable(),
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
      throw new DomainError("Isi alasan gagal antar dengan jelas.", {
        status: 400,
      });
    }

    const order = await recordFailedDeliveryAndReschedule({
      orderId: id,
      admin,
      reason: parsed.data.reason,
      courierName: parsed.data.courierName,
      newDeliverySlotId: parsed.data.newDeliverySlotId,
    });

    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
