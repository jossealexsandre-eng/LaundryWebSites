import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { ensureDefaultTurnaroundPackages } from "@/lib/domain/turnaround";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

const storePayloadSchema = z.object({
  action: z.enum([
    "UPDATE_STORE",
    "UPSERT_SERVICE",
    "ARCHIVE_SERVICE",
    "UPSERT_ZONE",
    "UPSERT_SLOT_TEMPLATE",
    "UPSERT_TURNAROUND_PACKAGE",
    "ADD_HOLIDAY",
    "DELETE_HOLIDAY",
  ]),
  data: z.record(z.string(), z.unknown()),
});

export async function GET() {
  try {
    await requireAdminActor();
    const [store, services, zones, turnaroundPackages] = await Promise.all([
      getStoreConfig(),
      prisma.laundryService.findMany({
        orderBy: [{ archivedAt: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.serviceZone.findMany({
        orderBy: { name: "asc" },
        include: {
          slotTemplates: {
            orderBy: [{ tripType: "asc" }, { startTime: "asc" }],
          },
        },
      }),
      ensureDefaultTurnaroundPackages(),
    ]);

    const midtrans = getMidtransConfig();

    return NextResponse.json({
      store,
      services: services.map((s) => ({
        ...s,
        minimumQty: Number(s.minimumQty),
      })),
      zones,
      turnaroundPackages,
      midtrans: {
        configured: midtrans.configured,
        environment: midtrans.environment,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireAdminActor();
    const body = await request.json();
    const parsed = storePayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError("Permintaan pengaturan tidak valid.", {
        status: 400,
      });
    }

    const { action, data } = parsed.data;

    if (action === "UPDATE_STORE") {
      const schema = z.object({
        storeName: z.string().trim().min(2).max(120),
        tagline: z.string().trim().min(2).max(191),
        logoUrl: z.string().trim().max(500).optional().nullable(),
        heroImage1Url: z.string().trim().max(500).optional().nullable(),
        heroImage2Url: z.string().trim().max(500).optional().nullable(),
        heroImage3Url: z.string().trim().max(500).optional().nullable(),
        address: z.string().trim().min(3).max(1000),
        phone: z.string().trim().max(32).optional().nullable(),
        whatsappNumber: z.string().trim().max(32).optional().nullable(),
        email: z.string().trim().max(191).optional().nullable(),
        timezone: z.string().trim().min(3).max(64).default("Asia/Jakarta"),
        allowCash: z.boolean(),
        allowDigital: z.boolean(),
        allowSelfDropoff: z.boolean(),
        allowPickupDelivery: z.boolean(),
        operatingHours: z
          .array(
            z.object({
              dayOfWeek: z.number().int().min(0).max(6),
              isOpen: z.boolean(),
              openTime: z.string().regex(/^\d{2}:\d{2}$/),
              closeTime: z.string().regex(/^\d{2}:\d{2}$/),
            })
          )
          .optional(),
      });
      const v = schema.parse(data);

      await prisma.$transaction(async (tx) => {
        await tx.storeSetting.update({
          where: { id: "default" },
          data: {
            storeName: v.storeName,
            tagline: v.tagline,
            logoUrl: v.logoUrl || null,
            heroImage1Url: v.heroImage1Url || null,
            heroImage2Url: v.heroImage2Url || null,
            heroImage3Url: v.heroImage3Url || null,
            address: v.address,
            phone: v.phone || null,
            whatsappNumber: v.whatsappNumber || null,
            email: v.email || null,
            timezone: v.timezone,
            allowCash: v.allowCash,
            allowDigital: v.allowDigital,
            allowSelfDropoff: v.allowSelfDropoff,
            allowPickupDelivery: v.allowPickupDelivery,
          },
        });

        if (v.operatingHours) {
          for (const h of v.operatingHours) {
            await tx.storeOperatingHour.upsert({
              where: {
                storeSettingId_dayOfWeek: {
                  storeSettingId: "default",
                  dayOfWeek: h.dayOfWeek,
                },
              },
              create: { storeSettingId: "default", ...h },
              update: {
                isOpen: h.isOpen,
                openTime: h.openTime,
                closeTime: h.closeTime,
              },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            actorUserId: admin.id,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: "STORE_SETTINGS_UPDATED",
            entityType: "StoreSetting",
            entityId: "default",
            summary: `Identitas dan pengaturan toko "${v.storeName}" diperbarui`,
          },
        });
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "UPSERT_SERVICE") {
      const schema = z.object({
        id: z.string().optional(),
        name: z.string().trim().min(2).max(120),
        slug: z.string().trim().min(2).max(100),
        description: z.string().trim().min(3).max(1000),
        pricingUnit: z.enum(["KG", "ITEM"]),
        priceAmount: z.number().int().positive(),
        minimumQty: z.number().positive(),
        estimatedHours: z.number().int().positive(),
        expressAvailable: z.boolean().default(false),
        expressPriceAmount: z.number().int().positive().nullable().optional(),
        expressHours: z.number().int().positive().nullable().optional(),
        sortOrder: z.number().int().default(0),
        isActive: z.boolean().default(true),
      });
      const v = schema.parse(data);

      const service = v.id
        ? await prisma.laundryService.update({
            where: { id: v.id },
            data: {
              name: v.name,
              slug: v.slug,
              description: v.description,
              pricingUnit: v.pricingUnit,
              priceAmount: v.priceAmount,
              minimumQty: v.minimumQty,
              estimatedHours: v.estimatedHours,
              expressAvailable: v.expressAvailable,
              expressPriceAmount: v.expressAvailable
                ? (v.expressPriceAmount ?? null)
                : null,
              expressHours: v.expressAvailable ? (v.expressHours ?? null) : null,
              sortOrder: v.sortOrder,
              isActive: v.isActive,
              archivedAt: v.isActive ? null : undefined,
            },
          })
        : await prisma.laundryService.create({
            data: {
              name: v.name,
              slug: v.slug,
              description: v.description,
              pricingUnit: v.pricingUnit,
              priceAmount: v.priceAmount,
              minimumQty: v.minimumQty,
              estimatedHours: v.estimatedHours,
              expressAvailable: v.expressAvailable,
              expressPriceAmount: v.expressAvailable
                ? (v.expressPriceAmount ?? null)
                : null,
              expressHours: v.expressAvailable ? (v.expressHours ?? null) : null,
              sortOrder: v.sortOrder,
              isActive: v.isActive,
            },
          });

      await prisma.auditLog.create({
        data: {
          actorUserId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: "SERVICE_UPSERTED",
          entityType: "LaundryService",
          entityId: service.id,
          summary: `Layanan "${service.name}" diperbarui (Rp${service.priceAmount}/${service.pricingUnit})`,
        },
      });

      return NextResponse.json({ service });
    }

    if (action === "ARCHIVE_SERVICE") {
      const schema = z.object({ id: z.string().min(1) });
      const v = schema.parse(data);
      const archived = await prisma.laundryService.update({
        where: { id: v.id },
        data: { isActive: false, archivedAt: new Date() },
      });
      return NextResponse.json({ service: archived });
    }

    if (action === "UPSERT_ZONE") {
      const schema = z.object({
        id: z.string().optional(),
        name: z.string().trim().min(2).max(120),
        kelurahanList: z.string().trim().min(2),
        postalCodes: z.string().trim().min(2),
        pickupFee: z.number().int().min(0),
        deliveryFee: z.number().int().min(0),
        isActive: z.boolean().default(true),
      });
      const v = schema.parse(data);
      const zone = v.id
        ? await prisma.serviceZone.update({
            where: { id: v.id },
            data: {
              name: v.name,
              kelurahanList: v.kelurahanList,
              postalCodes: v.postalCodes,
              pickupFee: v.pickupFee,
              deliveryFee: v.deliveryFee,
              isActive: v.isActive,
            },
          })
        : await prisma.serviceZone.create({
            data: {
              name: v.name,
              kelurahanList: v.kelurahanList,
              postalCodes: v.postalCodes,
              pickupFee: v.pickupFee,
              deliveryFee: v.deliveryFee,
              isActive: v.isActive,
              slotTemplates: {
                create: [
                  { tripType: "PICKUP", startTime: "09:00", endTime: "11:00", capacity: 3 },
                  { tripType: "PICKUP", startTime: "13:00", endTime: "15:00", capacity: 3 },
                  { tripType: "DELIVERY", startTime: "09:00", endTime: "11:00", capacity: 3 },
                  { tripType: "DELIVERY", startTime: "13:00", endTime: "15:00", capacity: 3 },
                ],
              },
            },
          });

      await prisma.auditLog.create({
        data: {
          actorUserId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: "ZONE_UPSERTED",
          entityType: "ServiceZone",
          entityId: zone.id,
          summary: `Zona "${zone.name}" diperbarui (jemput Rp${zone.pickupFee}, antar Rp${zone.deliveryFee})`,
        },
      });

      return NextResponse.json({ zone });
    }

    if (action === "UPSERT_SLOT_TEMPLATE") {
      const schema = z.object({
        id: z.string().optional(),
        zoneId: z.string().min(1),
        tripType: z.enum(["PICKUP", "DELIVERY"]),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        capacity: z.number().int().min(1).max(100),
        isActive: z.boolean().default(true),
      });
      const v = schema.parse(data);
      const tpl = v.id
        ? await prisma.slotTemplate.update({
            where: { id: v.id },
            data: {
              startTime: v.startTime,
              endTime: v.endTime,
              capacity: v.capacity,
              isActive: v.isActive,
            },
          })
        : await prisma.slotTemplate.create({
            data: {
              zoneId: v.zoneId,
              tripType: v.tripType,
              startTime: v.startTime,
              endTime: v.endTime,
              capacity: v.capacity,
              isActive: v.isActive,
            },
          });
      return NextResponse.json({ slotTemplate: tpl });
    }

    if (action === "UPSERT_TURNAROUND_PACKAGE") {
      const schema = z.object({
        id: z.string().min(1),
        pricePerKg: z.number().int().positive(),
        isRecommended: z.boolean().optional(),
        eligibleServiceIds: z.array(z.string()).nullable().optional(),
        maxWeightKg: z.number().positive().nullable().optional(),
        slotQuota: z.number().int().min(1).max(200),
        lastOrderTime: z
          .string()
          .regex(/^\d{2}:\d{2}$/)
          .nullable()
          .optional(),
        isActive: z.boolean(),
      });
      const v = schema.parse(data);

      const updatedPkg = await prisma.$transaction(async (tx) => {
        if (v.isRecommended) {
          await tx.turnaroundPackage.updateMany({
            where: { id: { not: v.id } },
            data: { isRecommended: false },
          });
        }
        const pkg = await tx.turnaroundPackage.update({
          where: { id: v.id },
          data: {
            pricePerKg: v.pricePerKg,
            isRecommended:
              v.isRecommended !== undefined ? v.isRecommended : undefined,
            eligibleServiceIdsJson:
              v.eligibleServiceIds && v.eligibleServiceIds.length > 0
                ? JSON.stringify(v.eligibleServiceIds)
                : null,
            maxWeightKg: v.maxWeightKg ?? null,
            slotQuota: v.slotQuota,
            lastOrderTime: v.lastOrderTime || null,
            isActive: v.isActive,
          },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: admin.id,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: "TURNAROUND_PACKAGE_UPDATED",
            entityType: "TurnaroundPackage",
            entityId: pkg.id,
            summary: `Paket waktu "${pkg.displayName}" diperbarui (Rp${pkg.pricePerKg}/kg, kuota ${pkg.slotQuota})`,
          },
        });
        return pkg;
      });

      return NextResponse.json({ turnaroundPackage: updatedPkg });
    }

    if (action === "ADD_HOLIDAY") {
      const schema = z.object({
        holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().trim().min(2).max(191),
      });
      const v = schema.parse(data);
      const holiday = await prisma.storeHoliday.upsert({
        where: {
          storeSettingId_holidayDate: {
            storeSettingId: "default",
            holidayDate: v.holidayDate,
          },
        },
        create: {
          storeSettingId: "default",
          holidayDate: v.holidayDate,
          reason: v.reason,
        },
        update: { reason: v.reason },
      });
      return NextResponse.json({ holiday });
    }

    if (action === "DELETE_HOLIDAY") {
      const schema = z.object({ id: z.string().min(1) });
      const v = schema.parse(data);
      await prisma.storeHoliday.delete({ where: { id: v.id } });
      return NextResponse.json({ deleted: true });
    }

    throw new DomainError("Tindakan pengaturan tidak dikenali.", { status: 400 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
