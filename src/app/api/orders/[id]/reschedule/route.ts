import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { rescheduleOrderSlotAtomic } from "@/lib/domain/orders";

const schema = z.object({
  tripType: z.enum(["PICKUP", "DELIVERY"]).default("PICKUP"),
  newSlotId: z.string().min(1),
  courierName: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Pilih slot pengganti yang valid.", { status: 400 });
    }

    if (parsed.data.tripType === "DELIVERY" && actor.role !== "ADMIN") {
      throw new DomainError("Jadwal pengantaran diatur oleh admin gerai.", {
        status: 403,
      });
    }

    const result = await rescheduleOrderSlotAtomic({
      orderId: id,
      tripType: parsed.data.tripType,
      newSlotId: parsed.data.newSlotId,
      actor,
      courierName: parsed.data.courierName,
      note: parsed.data.note,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
