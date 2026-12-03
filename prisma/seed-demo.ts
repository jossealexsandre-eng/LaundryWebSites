import "dotenv/config";
import { auth } from "../src/lib/auth";
import {
  encryptTrackingToken,
  generateOrderNumber,
  generateTrackingToken,
  hashTrackingToken,
} from "../src/lib/crypto";
import { addDaysToDateKey, getStoreDateKey } from "../src/lib/format";
import { DEFAULT_TURNAROUND_PACKAGES } from "../src/lib/domain/turnaround";
import { prisma } from "../src/lib/prisma";

async function ensureUser(params: {
  email: string;
  password: string;
  name: string;
  phone: string;
  role: "CUSTOMER" | "ADMIN";
}) {
  const existing = await prisma.user.findUnique({
    where: { email: params.email },
  });
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        role: params.role,
        phone: params.phone,
        name: params.name,
      },
    });
  }
  const created = await auth.api.signUpEmail({
    body: {
      email: params.email,
      password: params.password,
      name: params.name,
    },
  });
  return prisma.user.update({
    where: { id: created.user.id },
    data: {
      role: params.role,
      phone: params.phone,
      emailVerified: true,
    },
  });
}

async function main() {
  console.log("Menjalankan seed demo opsional Cleanly (data contoh UMKM)...");

  // 1. Pengaturan toko demo (ditandai isDemoMode = true)
  const store = await prisma.storeSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      storeName: "Cleanly",
      tagline: "Titip cucian dari rumah.",
      address: "Jl. Kemang Raya No. 48, Bangka, Jakarta Selatan (Contoh Demo)",
      phone: "021-7190-4820",
      whatsappNumber: "6281234567890",
      email: "halo@demo.cleanly.id",
      timezone: "Asia/Jakarta",
      allowCash: true,
      allowDigital: true,
      allowSelfDropoff: true,
      allowPickupDelivery: true,
      returnOnRejectFree: true,
      isDemoMode: true,
    },
    update: {
      storeName: "Cleanly",
      tagline: "Titip cucian dari rumah.",
      address: "Jl. Kemang Raya No. 48, Bangka, Jakarta Selatan (Contoh Demo)",
      phone: "021-7190-4820",
      whatsappNumber: "6281234567890",
      email: "halo@demo.cleanly.id",
      timezone: "Asia/Jakarta",
      isDemoMode: true,
    },
  });

  // Jam operasional 7 hari
  const hours = [
    { dayOfWeek: 0, isOpen: true, openTime: "09:00", closeTime: "17:00" },
    { dayOfWeek: 1, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    { dayOfWeek: 2, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    { dayOfWeek: 3, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    { dayOfWeek: 4, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    { dayOfWeek: 5, isOpen: true, openTime: "08:00", closeTime: "20:00" },
    { dayOfWeek: 6, isOpen: true, openTime: "08:00", closeTime: "20:00" },
  ];
  for (const h of hours) {
    await prisma.storeOperatingHour.upsert({
      where: {
        storeSettingId_dayOfWeek: {
          storeSettingId: store.id,
          dayOfWeek: h.dayOfWeek,
        },
      },
      create: { storeSettingId: store.id, ...h },
      update: h,
    });
  }

  // Contoh hari libur (5 hari dari hari ini agar bisa diuji)
  const todayKey = getStoreDateKey(new Date(), "Asia/Jakarta");
  const sampleHolidayDate = addDaysToDateKey(todayKey, 5);
  await prisma.storeHoliday.upsert({
    where: {
      storeSettingId_holidayDate: {
        storeSettingId: store.id,
        holidayDate: sampleHolidayDate,
      },
    },
    create: {
      storeSettingId: store.id,
      holidayDate: sampleHolidayDate,
      reason: "Libur Perawatan Mesin (Contoh Demo)",
    },
    update: {
      reason: "Libur Perawatan Mesin (Contoh Demo)",
    },
  });

  // 2. Katalog layanan demo (termasuk tarif uji persis Rp8.000/kg min 3 kg)
  const demoServices = [
    {
      slug: "cuci-lipat",
      name: "Cuci Lipat",
      description: "Cuci bersih, kering tuntas, dan lipat rapi.",
      pricingUnit: "KG" as const,
      priceAmount: 8000,
      minimumQty: 3.0,
      estimatedHours: 48,
      expressAvailable: true,
      expressPriceAmount: 12000,
      expressHours: 24,
      sortOrder: 1,
    },
    {
      slug: "cuci-setrika",
      name: "Cuci Setrika",
      description: "Cuci bersih dan setrika uap rapi untuk pakaian harian.",
      pricingUnit: "KG" as const,
      priceAmount: 10000,
      minimumQty: 3.0,
      estimatedHours: 48,
      expressAvailable: true,
      expressPriceAmount: 15000,
      expressHours: 24,
      sortOrder: 2,
    },
    {
      slug: "setrika-saja",
      name: "Setrika Saja",
      description: "Setrika uap presisi, siap gantung atau lipat.",
      pricingUnit: "KG" as const,
      priceAmount: 6000,
      minimumQty: 2.0,
      estimatedHours: 24,
      expressAvailable: true,
      expressPriceAmount: 9000,
      expressHours: 12,
      sortOrder: 3,
    },
    {
      slug: "bed-cover",
      name: "Bed Cover",
      description: "Cuci lembut kapasitas besar untuk bed cover dan selimut.",
      pricingUnit: "ITEM" as const,
      priceAmount: 25000,
      minimumQty: 1.0,
      estimatedHours: 72,
      expressAvailable: true,
      expressPriceAmount: 35000,
      expressHours: 36,
      sortOrder: 4,
    },
    {
      slug: "jas-kebaya",
      name: "Jas & Kebaya",
      description: "Perawatan khusus kain halus dengan cek noda manual.",
      pricingUnit: "ITEM" as const,
      priceAmount: 30000,
      minimumQty: 1.0,
      estimatedHours: 72,
      expressAvailable: false,
      expressPriceAmount: null,
      expressHours: null,
      sortOrder: 5,
    },
  ];

  const createdServices = [];
  for (const s of demoServices) {
    const svc = await prisma.laundryService.upsert({
      where: { slug: s.slug },
      create: { ...s, isActive: true, archivedAt: null },
      update: { ...s, isActive: true, archivedAt: null },
    });
    createdServices.push(svc);
  }

  // 2b. Paket Waktu Pengerjaan (5 paket standar: Hemat, Reguler, Ekspres, Kilat 5 Jam, Kilat 1 Jam)
  for (const pkg of DEFAULT_TURNAROUND_PACKAGES) {
    await prisma.turnaroundPackage.upsert({
      where: { code: pkg.code },
      create: { ...pkg, isActive: true },
      update: { ...pkg, isActive: true },
    });
  }

  // 3. Zona antar-jemput demo (Zona 1 = jemput Rp4.000, antar Rp6.000 sesuai contoh uji)
  const demoZones = [
    {
      name: "Kemang & Cipete (Contoh)",
      kelurahanList:
        "Bangka, Kemang, Cipete Utara, Cipete Selatan, Pela Mampang, Prapanca",
      postalCodes: "12730, 12150, 12410, 12720, 12160",
      pickupFee: 4000,
      deliveryFee: 6000,
    },
    {
      name: "Senopati & Kebayoran (Contoh)",
      kelurahanList: "Senayan, Selong, Rawa Barat, Melawai, Gunung, Kramat Pela",
      postalCodes: "12190, 12110, 12180, 12120, 12130",
      pickupFee: 5000,
      deliveryFee: 7000,
    },
    {
      name: "Tebet & Pancoran (Contoh)",
      kelurahanList:
        "Tebet Barat, Tebet Timur, Menteng Dalam, Kalibata, Duren Tiga",
      postalCodes: "12810, 12820, 12870, 12740, 12760",
      pickupFee: 6000,
      deliveryFee: 8000,
    },
  ];

  const createdZones = [];
  for (const z of demoZones) {
    const zone = await prisma.serviceZone.upsert({
      where: { name: z.name },
      create: { ...z, isActive: true },
      update: { ...z, isActive: true },
    });
    createdZones.push(zone);

    // Slot template untuk PICKUP dan DELIVERY
    const windows = [
      { startTime: "09:00", endTime: "11:00", capacity: 3 },
      { startTime: "13:00", endTime: "15:00", capacity: 3 },
      { startTime: "16:00", endTime: "18:00", capacity: 2 },
    ];
    for (const tripType of ["PICKUP", "DELIVERY"] as const) {
      for (const w of windows) {
        await prisma.slotTemplate.upsert({
          where: {
            zoneId_tripType_startTime_endTime: {
              zoneId: zone.id,
              tripType,
              startTime: w.startTime,
              endTime: w.endTime,
            },
          },
          create: {
            zoneId: zone.id,
            tripType,
            startTime: w.startTime,
            endTime: w.endTime,
            capacity: w.capacity,
            isActive: true,
          },
          update: {
            capacity: w.capacity,
            isActive: true,
          },
        });
      }
    }
  }

  // 4. Akun demo: 2 pelanggan (untuk uji isolasi kepemilikan & demo penjualan) + 1 admin demo
  const adminDemo = await ensureUser({
    email: "admin@demo.cleanly.id",
    password: "DemoAdmin123!",
    name: "Rina Pemilik (Demo)",
    phone: "081200001001",
    role: "ADMIN",
  });

  const customer1 = await ensureUser({
    email: "siti@demo.cleanly.id",
    password: "DemoPelanggan123!",
    name: "Siti Rahma (Demo)",
    phone: "081234560001",
    role: "CUSTOMER",
  });

  const customer2 = await ensureUser({
    email: "budi@demo.cleanly.id",
    password: "DemoPelanggan123!",
    name: "Budi Santoso (Demo)",
    phone: "081234560002",
    role: "CUSTOMER",
  });

  const zone1 = createdZones[0]!;
  const zone2 = createdZones[1]!;

  // Alamat tersimpan untuk masing-masing pelanggan demo
  const c1AddrCount = await prisma.customerAddress.count({
    where: { userId: customer1.id },
  });
  if (c1AddrCount === 0) {
    await prisma.customerAddress.create({
      data: {
        userId: customer1.id,
        label: "Rumah Kemang",
        recipientName: "Siti Rahma",
        phone: "081234560001",
        streetAddress: "Jl. Kemang Selatan VIII No. 12",
        kelurahan: "Bangka",
        kecamatan: "Mampang Prapatan",
        postalCode: "12730",
        zoneId: zone1.id,
        notes: "Pagar abu-abu, bel di kanan gerbang.",
        isDefault: true,
      },
    });
  }

  const c2AddrCount = await prisma.customerAddress.count({
    where: { userId: customer2.id },
  });
  if (c2AddrCount === 0) {
    await prisma.customerAddress.create({
      data: {
        userId: customer2.id,
        label: "Apartemen Senopati",
        recipientName: "Budi Santoso",
        phone: "081234560002",
        streetAddress: "Jl. Senopati Raya No. 22, Lobby Tower B",
        kelurahan: "Senayan",
        kecamatan: "Kebayoran Baru",
        postalCode: "12190",
        zoneId: zone2.id,
        notes: "Titip di resepsionis bila tidak di tempat.",
        isDefault: true,
      },
    });
  }

  // 5. Satu contoh pesanan selesai (tunai) bila tabel pesanan masih kosong
  const existingOrders = await prisma.order.count();
  if (existingOrders === 0) {
    const cuciSetrika = createdServices[1]!;
    const rawToken = generateTrackingToken();
    const orderNumber = generateOrderNumber(todayKey);

    const sampleOrder = await prisma.order.create({
      data: {
        orderNumber,
        customerId: customer2.id,
        customerName: "Budi Santoso (Demo)",
        customerPhone: "081234560002",
        customerEmail: customer2.email,
        sourceChannel: "ONLINE",
        fulfillmentMode: "SELF_DROPOFF",
        paymentMethod: "CASH",
        laundryStatus: "COMPLETED",
        paymentStatus: "PAID_CASH",
        fragrancePreference: "Tanpa pewangi",
        careNotes: "Pisahkan kemeja putih.",
        pickupFeeSnapshot: 0,
        deliveryFeeSnapshot: 0,
        estimatedSubtotal: 30000,
        estimatedTotal: 30000,
        finalSubtotal: 35000,
        finalTotal: 35000,
        currentQuoteVersion: 1,
        approvedQuoteVersion: 1,
        bagCount: 1,
        handedOverTo: "Budi Santoso",
        handedOverAt: new Date(),
        trackingTokenHash: hashTrackingToken(rawToken),
        trackingTokenEnc: encryptTrackingToken(rawToken),
        items: {
          create: {
            serviceId: cuciSetrika.id,
            serviceNameSnapshot: cuciSetrika.name,
            pricingUnitSnapshot: "KG",
            speedTier: "REGULAR",
            unitPriceSnapshot: 10000,
            minimumQtySnapshot: 3.0,
            estimatedHoursSnapshot: 48,
            estimatedQty: 3.0,
            actualQty: 3.5,
            estimatedLineTotal: 30000,
            actualLineTotal: 35000,
          },
        },
        quoteVersions: {
          create: {
            versionNumber: 1,
            itemsSnapshotJson: JSON.stringify({
              subtotal: 35000,
              pickupFee: 0,
              deliveryFee: 0,
              extraFee: 0,
              total: 35000,
            }),
            subtotalAmount: 35000,
            pickupFee: 0,
            deliveryFee: 0,
            extraFee: 0,
            totalAmount: 35000,
            differenceAmount: 5000,
            differenceExplanation:
              "Kenaikan Rp5.000 berasal dari berat aktual 3,50 kg (0,50 kg di atas estimasi awal 3,00 kg).",
            status: "APPROVED",
            createdByUserId: adminDemo.id,
            respondedAt: new Date(),
            approvedByRole: "CUSTOMER",
            approvedByUserId: customer2.id,
          },
        },
        statusEvents: {
          create: [
            {
              toLaundryStatus: "RECEIVED_AT_STORE",
              toPaymentStatus: "AWAITING_WEIGHING",
              publicMessage: "Cucian diterima di gerai (contoh data demo).",
              actorUserId: adminDemo.id,
              actorName: adminDemo.name,
            },
            {
              fromLaundryStatus: "RECEIVED_AT_STORE",
              toLaundryStatus: "COMPLETED",
              fromPaymentStatus: "UNPAID_CASH",
              toPaymentStatus: "PAID_CASH",
              publicMessage:
                "Pembayaran tunai Rp35.000 diterima dan cucian diserahkan kepada Budi Santoso.",
              actorUserId: adminDemo.id,
              actorName: adminDemo.name,
            },
          ],
        },
        cashReceipt: {
          create: {
            quoteVersion: 1,
            billAmount: 35000,
            cashTendered: 50000,
            changeAmount: 15000,
            handoverChannel: "STORE_COUNTER",
            receivedByUserId: adminDemo.id,
            receivedByName: adminDemo.name,
            note: "Contoh penerimaan kas demo.",
          },
        },
      },
    });
    console.log(`Contoh transaksi demo dibuat: ${sampleOrder.orderNumber}`);
  }

  console.log("Seed demo selesai!");
  console.log("Akun Demo:");
  console.log("  Admin      : admin@demo.cleanly.id / DemoAdmin123!");
  console.log("  Pelanggan 1: siti@demo.cleanly.id  / DemoPelanggan123!");
  console.log("  Pelanggan 2: budi@demo.cleanly.id  / DemoPelanggan123!");
}

main()
  .catch((err) => {
    console.error("Seed demo gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
