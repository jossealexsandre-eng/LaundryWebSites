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

const updateAddressSchema = z.object({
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;

    const existing = await prisma.customerAddress.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError("Alamat tidak ditemukan.", { status: 404 });
    }
    if (existing.userId !== actor.id && actor.role !== "ADMIN") {
      throw new DomainError("Anda tidak berwenang mengubah alamat ini.", {
        status: 403,
      });
    }

    const body = await request.json();
    const parsed = updateAddressSchema.safeParse(body);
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

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.isDefault) {
        await tx.customerAddress.updateMany({
          where: { userId: existing.userId, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.customerAddress.update({
        where: { id },
        data: {
          label: parsed.data.label,
          recipientName: parsed.data.recipientName,
          phone: parsed.data.phone,
          streetAddress: parsed.data.streetAddress,
          kelurahan: parsed.data.kelurahan,
          kecamatan: parsed.data.kecamatan,
          postalCode: parsed.data.postalCode,
          zoneId: resolvedZoneId,
          notes: parsed.data.notes || null,
          ...(parsed.data.isDefault !== undefined
            ? { isDefault: parsed.data.isDefault }
            : {}),
        },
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
    });

    return NextResponse.json({ address: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor();
    const { id } = await context.params;

    const existing = await prisma.customerAddress.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError("Alamat tidak ditemukan.", { status: 404 });
    }
    if (existing.userId !== actor.id && actor.role !== "ADMIN") {
      throw new DomainError("Anda tidak berwenang menghapus alamat ini.", {
        status: 403,
      });
    }

    await prisma.customerAddress.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
