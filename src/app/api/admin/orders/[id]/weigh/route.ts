import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { recordOrderWeighingAndQuote } from "@/lib/domain/orders";

const weighSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        actualQty: z.number().positive().max(500),
      })
    )
    .min(1),
  extraFeeAmount: z.number().int().min(0).max(5000000).default(0),
  extraFeeNote: z.string().trim().max(255).optional().nullable(),
  bagCount: z.number().int().min(1).max(50).optional(),
  reasonNote: z.string().trim().max(500).optional().nullable(),
  weighingPhotoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) =>
        val === "" ||
        /^\/api\/uploads\/[a-zA-Z0-9._-]+$/.test(val) ||
        /^https:\/\/[a-zA-Z0-9.-]+\.public\.blob\.vercel-storage\.com\/[a-zA-Z0-9/._-]+$/.test(
          val
        ),
      "URL foto bukti timbangan tidak valid."
    )
    .optional()
    .nullable(),
  approveInStoreNow: z.boolean().default(false),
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
    const parsed = weighSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        parsed.error.issues[0]?.message || "Data penimbangan tidak valid.",
        { status: 400 }
      );
    }

    const result = await recordOrderWeighingAndQuote({
      orderId: id,
      admin,
      ...parsed.data,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
