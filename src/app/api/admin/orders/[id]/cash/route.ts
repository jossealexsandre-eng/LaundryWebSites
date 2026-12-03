import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { recordCashPayment } from "@/lib/domain/orders";

const schema = z.object({
  cashTendered: z.number().int().positive(),
  handoverChannel: z.enum(["STORE_COUNTER", "COURIER_DELIVERY"]),
  handedOverTo: z.string().trim().max(120).optional().nullable(),
  completeOrderNow: z.boolean().default(false),
  note: z.string().trim().max(400).optional().nullable(),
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
      throw new DomainError("Data penerimaan tunai tidak valid.", {
        status: 400,
      });
    }

    const result = await recordCashPayment({
      orderId: id,
      admin,
      ...parsed.data,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
