import { NextRequest, NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertSameOrigin,
  requireActor,
} from "@/lib/auth-guard";
import { switchDigitalOrderToCash } from "@/lib/domain/orders";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;
    const order = await switchDigitalOrderToCash({ orderId: id, actor });
    return NextResponse.json({ order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
