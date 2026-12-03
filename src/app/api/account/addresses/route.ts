import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireActor,
} from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { matchZoneByQuery } from "@/lib/store-config";

const addressSchema = z.object({
  label: z.string().trim().min(1).max(60),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(32),
  streetAddress: z.string().trim().min(5).max(500),
  kelurahan: z.string().trim().min(2).max(120),
  kecamatan: z.string().trim().min(2).max(120),
  postalCode: z.string().trim().min(5).max(16),
  zoneId: z.string().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  try {
    const actor = await requireActor();
    const addresses = await prisma.customerAddress.findMany({
      where: { userId: actor.id },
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
    });
    return NextResponse.json({ addresses });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const body = await request.json();
    const parsed = addressSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Lengkapi seluruh kolom alamat dengan benar.", {
        status: 400,
      });
    }

    const activeZones = await prisma.serviceZone.findMany({
      where: { isActive: true },
    });

    let resolvedZoneId = parsed.data.zoneId || null;
    if (!resolvedZoneId) {
      const matched =
        matchZoneByQuery(activeZones, parsed.data.postalCode) ||
        matchZoneByQuery(activeZones, parsed.data.kelurahan);
      resolvedZoneId = matched?.id ?? null;
    }

    const created = await prisma.$transaction(async (tx) => {
      if (parsed.data.isDefault) {
        await tx.customerAddress.updateMany({
          where: { userId: actor.id },
          data: { isDefault: false },
        });
      }
      return tx.customerAddress.create({
        data: {
          userId: actor.id,
          label: parsed.data.label,
          recipientName: parsed.data.recipientName,
          phone: parsed.data.phone,
          streetAddress: parsed.data.streetAddress,
          kelurahan: parsed.data.kelurahan,
          kecamatan: parsed.data.kecamatan,
          postalCode: parsed.data.postalCode,
          zoneId: resolvedZoneId,
          notes: parsed.data.notes ?? null,
          isDefault: Boolean(parsed.data.isDefault),
        },
        include: { zone: true },
      });
    });

    return NextResponse.json({ address: created }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
