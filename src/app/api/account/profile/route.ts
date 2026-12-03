import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(32).optional().nullable(),
  defaultFragrance: z.string().trim().max(80).optional().nullable(),
  defaultCareNote: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  try {
    const actor = await requireActor();
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        defaultFragrance: true,
        defaultCareNote: true,
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          include: {
            zone: {
              select: {
                id: true,
                name: true,
                pickupFee: true,
                deliveryFee: true,
                isActive: true,
              },
            },
          },
        },
      },
    });
    return NextResponse.json({ user });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Data profil tidak valid.", { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: actor.id },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone ?? null,
        defaultFragrance: parsed.data.defaultFragrance ?? "Tanpa pewangi",
        defaultCareNote: parsed.data.defaultCareNote ?? null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        defaultFragrance: true,
        defaultCareNote: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
