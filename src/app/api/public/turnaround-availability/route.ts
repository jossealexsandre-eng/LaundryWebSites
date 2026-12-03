import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, DomainError } from "@/lib/auth-guard";
import { checkTurnaroundAvailability } from "@/lib/domain/turnaround";

const schema = z.object({
  packageCode: z.string().min(1),
  serviceIds: z.array(z.string()).default([]),
  estimatedWeightKg: z.number().positive().max(500).default(3),
  billableWeightKg: z.number().positive().max(500).optional(),
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        parsed.error.issues[0]?.message || "Parameter cek slot tidak valid.",
        { status: 400 }
      );
    }

    const result = await checkTurnaroundAvailability(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
