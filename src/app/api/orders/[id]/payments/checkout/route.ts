import { NextRequest, NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertSameOrigin,
  requireActor,
} from "@/lib/auth-guard";
import { initiateOrResumeDigitalCheckout } from "@/lib/domain/midtrans";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;

    const result = await initiateOrResumeDigitalCheckout({
      orderId: id,
      actor,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
