import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { createWalkInCashierOrder } from "@/lib/domain/orders";

const walkInSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(8).max(32),
  customerEmail: z.string().trim().email().optional().or(z.literal("")),
  paymentMethod: z.enum(["CASH", "DIGITAL"]),
  turnaroundPackageCode: z.string().trim().max(40).optional(),
  productionSlotId: z.string().trim().max(80).optional(),
  fragrancePreference: z.string().trim().min(1).max(80).default("Tanpa pewangi"),
  careNotes: z.string().trim().max(1000).optional(),
  bagCount: z.number().int().min(1).max(50).default(1),
  extraFeeAmount: z.number().int().min(0).max(5000000).default(0),
  extraFeeNote: z.string().trim().max(255).optional(),
  approveImmediatelyInStore: z.boolean().default(true),
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1),
        speedTier: z.enum(["REGULAR", "EXPRESS"]).default("REGULAR"),
        actualQty: z.number().positive().max(500),
        careNote: z.string().trim().max(255).optional(),
      })
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireAdminActor();
    const body = await request.json();
    const parsed = walkInSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        parsed.error.issues[0]?.message || "Data kasir tidak valid.",
        { status: 400 }
      );
    }

    const order = await createWalkInCashierOrder(admin, {
      ...parsed.data,
      customerEmail: parsed.data.customerEmail || undefined,
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
