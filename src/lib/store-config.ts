import { getActiveTurnaroundPackages } from "@/lib/domain/turnaround";
import { prisma } from "@/lib/prisma";

export const DEFAULT_VISUAL_ASSETS = {
  heroImage1Url: "/images/hero-machine-1.webp",
  heroImage2Url: "/images/hero-machine-2.webp",
  heroImage3Url: "/images/hero-machine-3.webp",
  towelsImageUrl: "/images/towels-stack.webp",
  rackImageUrl: "/images/clothes-rack.webp",
  careImageUrl: "/images/care-shirt-iron.webp",
  basketImageUrl: "/images/laundry-basket.webp",
} as const;

export async function getStoreConfig() {
  let setting = await prisma.storeSetting.findUnique({
    where: { id: "default" },
    include: {
      operatingHours: {
        orderBy: { dayOfWeek: "asc" },
      },
      holidays: {
        orderBy: { holidayDate: "asc" },
      },
    },
  });

  if (!setting) {
    setting = await prisma.storeSetting.create({
      data: {
        id: "default",
        storeName: "Cleanly",
        tagline: "Titip cucian dari rumah.",
        address: "Alamat gerai belum diatur. Ubah melalui Admin Pengaturan.",
        timezone: "Asia/Jakarta",
        allowCash: true,
        allowDigital: true,
        allowSelfDropoff: true,
        allowPickupDelivery: true,
        returnOnRejectFree: true,
        isDemoMode: false,
        operatingHours: {
          create: [
            { dayOfWeek: 0, isOpen: true, openTime: "09:00", closeTime: "17:00" },
            { dayOfWeek: 1, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 2, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 3, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 4, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 5, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 6, isOpen: true, openTime: "08:00", closeTime: "20:00" },
          ],
        },
      },
      include: {
        operatingHours: { orderBy: { dayOfWeek: "asc" } },
        holidays: { orderBy: { holidayDate: "asc" } },
      },
    });
  }

  return {
    ...setting,
    heroImage1Url: setting.heroImage1Url || DEFAULT_VISUAL_ASSETS.heroImage1Url,
    heroImage2Url: setting.heroImage2Url || DEFAULT_VISUAL_ASSETS.heroImage2Url,
    heroImage3Url: setting.heroImage3Url || DEFAULT_VISUAL_ASSETS.heroImage3Url,
    towelsImageUrl:
      setting.towelsImageUrl || DEFAULT_VISUAL_ASSETS.towelsImageUrl,
    rackImageUrl: setting.rackImageUrl || DEFAULT_VISUAL_ASSETS.rackImageUrl,
    careImageUrl: setting.careImageUrl || DEFAULT_VISUAL_ASSETS.careImageUrl,
    basketImageUrl:
      setting.basketImageUrl || DEFAULT_VISUAL_ASSETS.basketImageUrl,
  };
}

export async function getActiveCatalog() {
  const [services, zones, turnaroundPackages] = await Promise.all([
    prisma.laundryService.findMany({
      where: { isActive: true, archivedAt: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.serviceZone.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: {
        slotTemplates: {
          where: { isActive: true },
          orderBy: [{ tripType: "asc" }, { startTime: "asc" }],
        },
      },
    }),
    getActiveTurnaroundPackages(),
  ]);

  return {
    services: services.map((s) => ({
      ...s,
      minimumQty: Number(s.minimumQty),
    })),
    zones,
    turnaroundPackages,
  };
}

export function matchZoneByQuery(
  zones: Array<{
    id: string;
    name: string;
    kelurahanList: string;
    postalCodes: string;
    pickupFee: number;
    deliveryFee: number;
  }>,
  query: string
) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  for (const zone of zones) {
    const postalTokens = zone.postalCodes
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (postalTokens.some((code) => code === normalized)) {
      return zone;
    }
    const kelurahanTokens = zone.kelurahanList
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (
      kelurahanTokens.some(
        (k) => k === normalized || k.includes(normalized) || normalized.includes(k)
      )
    ) {
      return zone;
    }
    if (zone.name.toLowerCase().includes(normalized)) {
      return zone;
    }
  }
  return null;
}
