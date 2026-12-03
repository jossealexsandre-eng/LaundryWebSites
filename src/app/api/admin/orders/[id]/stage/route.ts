import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { advanceOrderOperationalStage } from "@/lib/domain/orders";

const stageSchema = z.object({
  targetStatus: z.enum([
    "PICKUP_CONFIRMED",
    "PICKED_UP",
    "RECEIVED_AT_STORE",
    "IN_PROCESS",
    "READY_FOR_PICKUP",
    "READY_FOR_DELIVERY",
    "OUT_FOR_DELIVERY",
    "COMPLETED",
  ]),
  expectedVersion: z.number().int().positive().optional(),
  courierName: z.string().trim().max(120).optional().nullable(),
  handedOverTo: z.string().trim().max(120).optional().nullable(),
  estimatedCompletionAt: z.string().datetime().optional().nullable(),
  deliverySlotId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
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
    const parsed = stageSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        parsed.error.issues[0]?.message || "Permintaan perubahan tahap tidak valid.",
        { status: 400 }
      );
    }

    const order = await advanceOrderOperationalStage({
      orderId: id,
      admin,
      targetStatus: parsed.data.targetStatus,
      expectedVersion: parsed.data.expectedVersion,
      courierName: parsed.data.courierName,
      handedOverTo: parsed.data.handedOverTo,
      estimatedCompletionAt:
        parsed.data.estimatedCompletionAt === undefined
          ? undefined
          : parsed.data.estimatedCompletionAt
            ? new Date(parsed.data.estimatedCompletionAt)
            : null,
      deliverySlotId: parsed.data.deliverySlotId,
      note: parsed.data.note,
    });

    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
