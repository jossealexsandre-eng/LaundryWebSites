import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { respondToQuoteVersion } from "@/lib/domain/orders";

const schema = z.object({
  quoteVersion: z.number().int().positive(),
  decision: z.enum(["APPROVE", "REQUEST_REVISION"]),
  note: z.string().trim().max(500).optional().nullable(),
  inStoreApproval: z.boolean().optional(),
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
      throw new DomainError("Permintaan persetujuan tagihan tidak valid.", {
        status: 400,
      });
    }

    const order = await respondToQuoteVersion({
      orderId: id,
      quoteVersion: parsed.data.quoteVersion,
      decision: parsed.data.decision,
      note: parsed.data.note,
      actor,
      inStoreApproval:
        actor.role === "ADMIN" ? Boolean(parsed.data.inStoreApproval) : false,
    });

    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
