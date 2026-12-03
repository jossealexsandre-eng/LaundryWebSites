import "dotenv/config";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

// Point Prisma at cleanly_test BEFORE importing prisma or domain modules!
const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  "mysql://cleanly_app:CleanlyDev2026!@127.0.0.1:3306/cleanly_test";
process.env.DATABASE_URL = testDbUrl;

import type { AuthenticatedActor } from "@/lib/auth-guard";
import { decryptTrackingToken, hashTrackingToken } from "@/lib/crypto";
import {
  initiateOrResumeDigitalCheckout,
  reconcileMidtransAttempt,
  type MidtransStatusPayload,
} from "@/lib/domain/midtrans";
import {
  advanceOrderOperationalStage,
  cancelOrderBeforePickup,
  createOnlineOrder,
  recordCashPayment,
  recordFailedDeliveryAndReschedule,
  recordOrderWeighingAndQuote,
  recordPaymentCorrection,
  rescheduleOrderSlotAtomic,
  respondToQuoteVersion,
  switchDigitalOrderToCash,
} from "@/lib/domain/orders";
import { generateOwnerReport, serializeReportToCsv } from "@/lib/domain/reports";
import { getAvailableSlotsForDate } from "@/lib/domain/slots";
import {
  checkTurnaroundAvailability,
  ensureDefaultTurnaroundPackages,
  storeWallTimeToUtc,
} from "@/lib/domain/turnaround";
import {
  addDaysToDateKey,
  getStoreDateKey,
  getStoreTimeHHMM,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";

const adminActor: AuthenticatedActor = {
  id: "test-admin-1",
  name: "Admin Pengujian",
  email: "admin-test@cleanly.local",
  role: "ADMIN",
  phone: "081200000001",
};

const cust1Actor: AuthenticatedActor = {
  id: "test-cust-1",
  name: "Siti Uji",
  email: "siti-test@cleanly.local",
  role: "CUSTOMER",
  phone: "081200000011",
};

const cust2Actor: AuthenticatedActor = {
  id: "test-cust-2",
  name: "Budi Uji",
  email: "budi-test@cleanly.local",
  role: "CUSTOMER",
  phone: "081200000022",
};

let svcCuciLipatId = "";
let zone1Id = "";
let openDateKey = "";
let nextOpenDateKey = "";
let holidayDateKey = "";

async function resetTestDatabase() {
  const rows = await prisma.$queryRawUnsafe<Array<{ db: string }>>(
    "SELECT DATABASE() AS db"
  );
  if (rows[0]?.db !== "cleanly_test") {
    throw new Error(
      `SAFETY GUARD: refusing to run integration reset against database "${rows[0]?.db}" (expected "cleanly_test").`
    );
  }
  await prisma.auditLog.deleteMany();
  await prisma.paymentCorrection.deleteMany();
  await prisma.cashReceipt.deleteMany();
  await prisma.paymentProviderEvent.deleteMany();
  await prisma.paymentAttempt.deleteMany();
  await prisma.orderStatusEvent.deleteMany();
  await prisma.tripAttempt.deleteMany();
  await prisma.productionSlotReservation.deleteMany();
  await prisma.slotReservation.deleteMany();
  await prisma.orderTrip.deleteMany();
  await prisma.orderQuoteVersion.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.productionSlot.deleteMany();
  await prisma.turnaroundPackage.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.slotTemplate.deleteMany();
  await prisma.customerAddress.deleteMany();
  await prisma.serviceZone.deleteMany();
  await prisma.laundryService.deleteMany();
  await prisma.storeHoliday.deleteMany();
  await prisma.storeOperatingHour.deleteMany();
  await prisma.storeSetting.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();

  const todayKey = getStoreDateKey(new Date(), "Asia/Jakarta");
  openDateKey = addDaysToDateKey(todayKey, 1);
  nextOpenDateKey = addDaysToDateKey(todayKey, 2);
  holidayDateKey = addDaysToDateKey(todayKey, 4);

  await prisma.user.createMany({
    data: [
      { ...adminActor, emailVerified: true },
      { ...cust1Actor, emailVerified: true },
      { ...cust2Actor, emailVerified: true },
    ],
  });

  await prisma.storeSetting.create({
    data: {
      id: "default",
      storeName: "Cleanly Test",
      tagline: "Titip cucian dari rumah.",
      address: "Jl. Pengujian No. 1",
      timezone: "Asia/Jakarta",
      allowCash: true,
      allowDigital: true,
      allowPickupDelivery: true,
      allowSelfDropoff: true,
      operatingHours: {
        create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          isOpen: true,
          openTime: "08:00",
          closeTime: "20:00",
        })),
      },
      holidays: {
        create: {
          holidayDate: holidayDateKey,
          reason: "Libur Pengujian",
        },
      },
    },
  });

  const svc = await prisma.laundryService.create({
    data: {
      slug: "cuci-lipat",
      name: "Cuci Lipat",
      description: "Cuci bersih lipat rapi",
      pricingUnit: "KG",
      priceAmount: 8000,
      minimumQty: 3.0,
      estimatedHours: 48,
      expressAvailable: true,
      expressPriceAmount: 12000,
      expressHours: 24,
      isActive: true,
    },
  });
  svcCuciLipatId = svc.id;

  const zone = await prisma.serviceZone.create({
    data: {
      name: "Kemang Uji",
      kelurahanList: "Bangka, Kemang",
      postalCodes: "12730",
      pickupFee: 4000,
      deliveryFee: 6000,
      isActive: true,
      slotTemplates: {
        create: [
          { tripType: "PICKUP", startTime: "09:00", endTime: "11:00", capacity: 1 },
          { tripType: "PICKUP", startTime: "13:00", endTime: "15:00", capacity: 3 },
          { tripType: "DELIVERY", startTime: "09:00", endTime: "11:00", capacity: 2 },
          { tripType: "DELIVERY", startTime: "13:00", endTime: "15:00", capacity: 2 },
        ],
      },
    },
  });
  zone1Id = zone.id;
  await ensureDefaultTurnaroundPackages(prisma);
}

describe("Integrasi MySQL Cleanly (cleanly_test)", () => {
  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("1. Alur Rp34.000 -> timbang 3,50 kg -> minta koreksi -> tolak versi usang -> setujui v2 -> edit tarif toko tidak ubah nota -> gagal antar & jadwal ulang -> tunai idempoten & rekap CSV", async () => {
    const avail = await getAvailableSlotsForDate({
      zoneId: zone1Id,
      slotDate: openDateKey,
      tripType: "PICKUP",
    });
    expect(avail.isOpen).toBe(true);
    const pickupSlot = avail.slots[1]!; // kapasitas 3

    // Checkout estimasi Rp34.000 (2,40 kg min 3 kg = 24k + 4k + 6k)
    const { order } = await createOnlineOrder(cust1Actor, {
      idempotencyKey: "idem-demo-34000",
      fulfillmentMode: "PICKUP_DELIVERY",
      paymentMethod: "CASH",
      zoneId: zone1Id,
      slotId: pickupSlot.id,
      phone: "081234560001",
      recipientName: "Siti Uji",
      streetAddress: "Jl. Kemang No. 10",
      kelurahan: "Bangka",
      postalCode: "12730",
      fragrancePreference: "Tanpa pewangi",
      careNotes: "Pisahkan kemeja putih",
      items: [
        {
          serviceId: svcCuciLipatId,
          speedTier: "REGULAR",
          estimatedQty: 2.4,
        },
      ],
    });
    expect(order.estimatedTotal).toBe(34000);

    // Idempotency retry returns same order without double booking
    const retryRes = await createOnlineOrder(cust1Actor, {
      idempotencyKey: "idem-demo-34000",
      fulfillmentMode: "PICKUP_DELIVERY",
      paymentMethod: "CASH",
      zoneId: zone1Id,
      slotId: pickupSlot.id,
      phone: "081234560001",
      streetAddress: "Jl. Kemang No. 10",
      fragrancePreference: "Tanpa pewangi",
      items: [
        { serviceId: svcCuciLipatId, speedTier: "REGULAR", estimatedQty: 2.4 },
      ],
    });
    expect(retryRes.deduplicated).toBe(true);
    expect(retryRes.order.id).toBe(order.id);

    // Jemput -> Dijemput -> Diterima
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "PICKUP_CONFIRMED",
      courierName: "Agus Kurir",
    });
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "PICKED_UP",
    });
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "RECEIVED_AT_STORE",
    });

    // Timbang v1: 3.80 kg (salah timbang), pelanggan minta koreksi
    const itemId = order.items[0]!.id;
    const weighV1 = await recordOrderWeighingAndQuote({
      orderId: order.id,
      admin: adminActor,
      items: [{ orderItemId: itemId, actualQty: 3.8 }],
      bagCount: 2,
    });
    expect(weighV1.quote.versionNumber).toBe(1);

    await respondToQuoteVersion({
      orderId: order.id,
      quoteVersion: 1,
      decision: "REQUEST_REVISION",
      note: "Mohon timbang ulang tanpa tas plastik",
      actor: cust1Actor,
    });

    // Admin kirim revisi v2: 3.50 kg = Rp38.000
    const weighV2 = await recordOrderWeighingAndQuote({
      orderId: order.id,
      admin: adminActor,
      items: [{ orderItemId: itemId, actualQty: 3.5 }],
      bagCount: 2,
    });
    expect(weighV2.quote.versionNumber).toBe(2);
    expect(weighV2.quote.totalAmount).toBe(38000);
    expect(weighV2.quote.differenceExplanation).toContain("0,50 kg");

    // Pelanggan mencoba menyetujui versi usang v1 -> HARUS DITOLAK!
    await expect(
      respondToQuoteVersion({
        orderId: order.id,
        quoteVersion: 1,
        decision: "APPROVE",
        actor: cust1Actor,
      })
    ).rejects.toThrow(/usang/i);

    // Pelanggan lain mencoba menyetujui tagihan Siti -> HARUS DITOLAK!
    await expect(
      respondToQuoteVersion({
        orderId: order.id,
        quoteVersion: 2,
        decision: "APPROVE",
        actor: cust2Actor,
      })
    ).rejects.toThrow(/tidak berwenang/i);

    // Siti menyetujui v2 (Rp38.000)
    const approved = await respondToQuoteVersion({
      orderId: order.id,
      quoteVersion: 2,
      decision: "APPROVE",
      actor: cust1Actor,
    });
    expect(approved.finalTotal).toBe(38000);
    expect(approved.paymentStatus).toBe("UNPAID_CASH");

    // Admin mengubah tarif katalog Cuci Lipat menjadi Rp14.000/kg -> pesanan lama tetap Rp38.000!
    await prisma.laundryService.update({
      where: { id: svcCuciLipatId },
      data: { priceAmount: 14000 },
    });
    const checkUnchanged = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(checkUnchanged.finalTotal).toBe(38000);

    // Kembalikan tarif demo ke Rp8.000 untuk tes berikutnya
    await prisma.laundryService.update({
      where: { id: svcCuciLipatId },
      data: { priceAmount: 8000 },
    });

    // Proses cuci (tunai boleh mulai sebelum lunas) -> Siap diantar -> Dalam pengantaran
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "IN_PROCESS",
    });

    const delivSlots = await getAvailableSlotsForDate({
      zoneId: zone1Id,
      slotDate: nextOpenDateKey,
      tripType: "DELIVERY",
    });
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "READY_FOR_DELIVERY",
      deliverySlotId: delivSlots.slots[0]!.id,
    });
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "OUT_FOR_DELIVERY",
      courierName: "Agus Kurir",
    });

    // Gagal antar -> jadwal ulang ke slot antar ke-2; pastikan BELUM masuk rekap dana diterima!
    await recordFailedDeliveryAndReschedule({
      orderId: order.id,
      admin: adminActor,
      reason: "Penerima sedang di luar rumah",
      courierName: "Agus Kurir",
      newDeliverySlotId: delivSlots.slots[1]!.id,
    });

    const reportBeforeCash = await generateOwnerReport({ mode: "month" });
    expect(reportBeforeCash.summary.cashReceivedTotal).toBe(0);

    // Berangkatkan lagi & terima tunai Rp50.000 (kembali Rp12.000, masuk kas HANYA Rp38.000!)
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "OUT_FOR_DELIVERY",
      courierName: "Agus Kurir",
    });

    const cashRes = await recordCashPayment({
      orderId: order.id,
      admin: adminActor,
      cashTendered: 50000,
      handoverChannel: "COURIER_DELIVERY",
      handedOverTo: "Siti Uji",
      completeOrderNow: true,
    });
    expect(cashRes.receipt.billAmount).toBe(38000);
    expect(cashRes.receipt.changeAmount).toBe(12000);
    expect(cashRes.order.laundryStatus).toBe("COMPLETED");
    expect(cashRes.order.paymentStatus).toBe("PAID_CASH");

    // Ulangi aksi penerimaan tunai -> HARUS DITOLAK agar kas tidak tercatat 2 kali!
    await expect(
      recordCashPayment({
        orderId: order.id,
        admin: adminActor,
        cashTendered: 38000,
        handoverChannel: "COURIER_DELIVERY",
      })
    ).rejects.toThrow(/sudah tercatat/i);

    // Verifikasi rekap pemilik & CSV cocok 100%
    const reportAfterCash = await generateOwnerReport({ mode: "month" });
    expect(reportAfterCash.summary.cashReceivedTotal).toBe(38000);
    const csv = serializeReportToCsv(reportAfterCash);
    expect(csv).toContain(order.orderNumber);
    expect(csv).toContain("38000");

    // Verifikasi token tracking publik hanya pakai hash
    const rawToken = decryptTrackingToken(checkUnchanged.trackingTokenEnc);
    expect(rawToken).toBeTruthy();
    expect(hashTrackingToken(rawToken!)).toBe(checkUnchanged.trackingTokenHash);
  });

  it("2. Dua pelanggan memperebutkan slot terakhir (kapasitas 1) secara bersamaan: tepat 1 berhasil, 1 ditolak dengan alternatif", async () => {
    const avail = await getAvailableSlotsForDate({
      zoneId: zone1Id,
      slotDate: openDateKey,
      tripType: "PICKUP",
    });
    const lastSlot = avail.slots.find((s) => s.startTime === "09:00")!;
    expect(lastSlot.capacity).toBe(1);
    expect(lastSlot.remaining).toBe(1);

    const payload = {
      fulfillmentMode: "PICKUP_DELIVERY" as const,
      paymentMethod: "CASH" as const,
      zoneId: zone1Id,
      slotId: lastSlot.id,
      phone: "081299990000",
      streetAddress: "Jl. Kemang Uji 5",
      fragrancePreference: "Tanpa pewangi",
      items: [
        { serviceId: svcCuciLipatId, speedTier: "REGULAR" as const, estimatedQty: 3 },
      ],
    };

    const results = await Promise.allSettled([
      createOnlineOrder(cust1Actor, payload),
      createOnlineOrder(cust2Actor, payload),
    ]);

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");

    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);

    const dbSlot = await prisma.scheduleSlot.findUniqueOrThrow({
      where: { id: lastSlot.id },
    });
    expect(dbSlot.reservedCount).toBe(1);

    // Tes ganti jadwal atomik & pembatalan melepas slot kembali
    const winningOrder = (
      succeeded[0] as PromiseFulfilledResult<{ order: { id: string; customerId: string | null } }>
    ).value.order;
    const winnerActor =
      winningOrder.customerId === cust1Actor.id ? cust1Actor : cust2Actor;
    const altSlot = avail.slots.find((s) => s.startTime === "13:00")!;

    await rescheduleOrderSlotAtomic({
      orderId: winningOrder.id,
      tripType: "PICKUP",
      newSlotId: altSlot.id,
      actor: winnerActor,
    });

    const oldSlotAfterResched = await prisma.scheduleSlot.findUniqueOrThrow({
      where: { id: lastSlot.id },
    });
    expect(oldSlotAfterResched.reservedCount).toBe(0);

    await cancelOrderBeforePickup({
      orderId: winningOrder.id,
      actor: winnerActor,
    });
    const cancelledOrder = await prisma.order.findUniqueOrThrow({
      where: { id: winningOrder.id },
    });
    expect(cancelledOrder.laundryStatus).toBe("CANCELLED");

    // Hari libur & area luar cakupan ditolak
    const holStatus = await getAvailableSlotsForDate({
      zoneId: zone1Id,
      slotDate: holidayDateKey,
      tripType: "PICKUP",
    });
    expect(holStatus.isOpen).toBe(false);

    await expect(
      createOnlineOrder(cust1Actor, {
        ...payload,
        zoneId: "zona-tidak-ada",
      })
    ).rejects.toThrow(/luar cakupan/i);
  });

  it("3. Pembayaran digital Midtrans (fixture): idempoten double-click, nominal mismatch ditolak, settlement verified, duplikat & late pending tidak regresi, expire -> retry / switch cash", async () => {
    // Buat pesanan gerai Rp28.000 dengan metode DIGITAL
    const { order } = await createOnlineOrder(cust2Actor, {
      fulfillmentMode: "SELF_DROPOFF",
      paymentMethod: "DIGITAL",
      phone: "081234560002",
      fragrancePreference: "Tanpa pewangi",
      items: [
        { serviceId: svcCuciLipatId, speedTier: "REGULAR", estimatedQty: 3.5 },
      ],
    });
    expect(order.estimatedTotal).toBe(28000);

    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "RECEIVED_AT_STORE",
    });
    await recordOrderWeighingAndQuote({
      orderId: order.id,
      admin: adminActor,
      items: [{ orderItemId: order.items[0]!.id, actualQty: 3.5 }],
      approveInStoreNow: true,
    });

    // Tidak boleh cuci sebelum lunas digital!
    await expect(
      advanceOrderOperationalStage({
        orderId: order.id,
        admin: adminActor,
        targetStatus: "IN_PROCESS",
      })
    ).rejects.toThrow(/terverifikasi/i);

    // Mock Snap creator (fixture)
    let snapCallCount = 0;
    const fakeSnapCreator = async (p: { merchantReference: string }) => {
      snapCallCount++;
      return {
        token: `snap-tok-${p.merchantReference}`,
        redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${p.merchantReference}`,
      };
    };

    // Buat percobaan pertama
    const c1 = await initiateOrResumeDigitalCheckout({
      orderId: order.id,
      actor: cust2Actor,
      snapCreator: fakeSnapCreator,
    });
    expect(c1.resumed).toBe(false);
    expect(snapCallCount).toBe(1);

    // Klik ganda / lanjutkan pembayaran -> mengembalikan percobaan aktif yang SAMA!
    const c2 = await initiateOrResumeDigitalCheckout({
      orderId: order.id,
      actor: cust2Actor,
      snapCreator: fakeSnapCreator,
    });
    expect(c2.resumed).toBe(true);
    expect(c2.attempt.merchantReference).toBe(c1.attempt.merchantReference);
    expect(snapCallCount).toBe(1);

    // 1. Nominal tidak cocok -> REJECTED_AMOUNT_MISMATCH, order tetap belum lunas!
    const mismatch = await reconcileMidtransAttempt({
      merchantReference: c1.attempt.merchantReference,
      source: "WEBHOOK",
      skipSignatureCheck: true,
      statusFetcher: async (ref): Promise<MidtransStatusPayload> => ({
        order_id: ref,
        transaction_id: "tx-bad-amount",
        transaction_status: "settlement",
        status_code: "200",
        gross_amount: "1000.00",
        currency: "IDR",
        payment_type: "qris",
      }),
    });
    expect(mismatch.outcome).toBe("REJECTED_AMOUNT_MISMATCH");
    expect(mismatch.orderPaymentStatus).not.toBe("PAID_DIGITAL");

    // 2. Pending valid
    const pendingRes = await reconcileMidtransAttempt({
      merchantReference: c1.attempt.merchantReference,
      source: "WEBHOOK",
      skipSignatureCheck: true,
      statusFetcher: async (ref): Promise<MidtransStatusPayload> => ({
        order_id: ref,
        transaction_id: "tx-100",
        transaction_status: "pending",
        status_code: "201",
        gross_amount: "28000.00",
        currency: "IDR",
        payment_type: "qris",
      }),
    });
    expect(pendingRes.outcome).toBe("APPLIED");
    expect(pendingRes.orderPaymentStatus).toBe("DIGITAL_PENDING");

    // Tidak boleh beralih ke tunai saat attempt masih PENDING!
    await expect(
      switchDigitalOrderToCash({ orderId: order.id, actor: cust2Actor })
    ).rejects.toThrow(/aktif/i);

    // 3. Settlement valid -> PAID_DIGITAL
    const settledPayload: MidtransStatusPayload = {
      order_id: c1.attempt.merchantReference,
      transaction_id: "tx-100",
      transaction_status: "settlement",
      status_code: "200",
      gross_amount: "28000.00",
      currency: "IDR",
      payment_type: "qris",
      settlement_time: "2026-11-24 12:00:00",
    };
    const paidRes = await reconcileMidtransAttempt({
      merchantReference: c1.attempt.merchantReference,
      source: "WEBHOOK",
      skipSignatureCheck: true,
      statusFetcher: async () => settledPayload,
    });
    expect(paidRes.outcome).toBe("APPLIED");
    expect(paidRes.orderPaymentStatus).toBe("PAID_DIGITAL");

    // 4. Notifikasi settlement berulang -> IGNORED_DUPLICATE
    const dupRes = await reconcileMidtransAttempt({
      merchantReference: c1.attempt.merchantReference,
      source: "WEBHOOK",
      skipSignatureCheck: true,
      statusFetcher: async () => settledPayload,
    });
    expect(dupRes.outcome).toBe("IGNORED_DUPLICATE");

    // 5. Notifikasi pending / expire terlambat sesudah sukses -> IGNORED_REGRESSION!
    const latePending = await reconcileMidtransAttempt({
      merchantReference: c1.attempt.merchantReference,
      source: "WEBHOOK",
      skipSignatureCheck: true,
      statusFetcher: async (ref): Promise<MidtransStatusPayload> => ({
        order_id: ref,
        transaction_id: "tx-100",
        transaction_status: "expire",
        status_code: "202",
        gross_amount: "28000.00",
        currency: "IDR",
        payment_type: "qris",
      }),
    });
    expect(latePending.outcome).toBe("IGNORED_REGRESSION");
    expect(latePending.orderPaymentStatus).toBe("PAID_DIGITAL");

    // Kini boleh masuk proses cuci!
    await advanceOrderOperationalStage({
      orderId: order.id,
      admin: adminActor,
      targetStatus: "IN_PROCESS",
    });

    // Uji koreksi dana terpisah
    await recordPaymentCorrection({
      orderId: order.id,
      admin: adminActor,
      correctionType: "REFUND",
      amount: -2000,
      reason: "Koreksi promo demo",
    });

    const report = await generateOwnerReport({ mode: "month" });
    expect(report.summary.digitalVerifiedTotal).toBe(28000);
    expect(report.summary.correctionsNetTotal).toBe(-2000);

    // Uji pesanan digital ke-2: expire -> boleh buat attempt baru atau beralih ke tunai!
    const { order: orderExp } = await createOnlineOrder(cust2Actor, {
      fulfillmentMode: "SELF_DROPOFF",
      paymentMethod: "DIGITAL",
      phone: "081234560002",
      fragrancePreference: "Tanpa pewangi",
      items: [
        { serviceId: svcCuciLipatId, speedTier: "REGULAR", estimatedQty: 3.0 },
      ],
    });
    await advanceOrderOperationalStage({
      orderId: orderExp.id,
      admin: adminActor,
      targetStatus: "RECEIVED_AT_STORE",
    });
    await recordOrderWeighingAndQuote({
      orderId: orderExp.id,
      admin: adminActor,
      items: [{ orderItemId: orderExp.items[0]!.id, actualQty: 3.0 }],
      approveInStoreNow: true,
    });
    const expCheckout = await initiateOrResumeDigitalCheckout({
      orderId: orderExp.id,
      actor: cust2Actor,
      snapCreator: fakeSnapCreator,
    });
    await reconcileMidtransAttempt({
      merchantReference: expCheckout.attempt.merchantReference,
      source: "MANUAL_SYNC",
      statusFetcher: async (ref) => ({
        order_id: ref,
        transaction_id: "tx-exp-1",
        transaction_status: "expire",
        status_code: "202",
        gross_amount: "24000.00",
        currency: "IDR",
      }),
    });
    const switched = await switchDigitalOrderToCash({
      orderId: orderExp.id,
      actor: cust2Actor,
    });
    expect(switched.paymentMethod).toBe("CASH");
    expect(switched.paymentStatus).toBe("UNPAID_CASH");
  });

  it("4. Pilih Waktu Pengerjaan di MySQL: 5 tarif 3 kg (21k/24k/30k/90k/150k), snapshot kebal edit harga, Mulai proses 10.00 -> siap 15.00, slot penuh, dan jelang toko tutup", async () => {
    const morningNow = storeWallTimeToUtc(openDateKey, "09:30", "Asia/Jakarta");

    // 4a. Uji kelima paket untuk 3 kg sebelum ongkir
    const cases: Array<{ code: string; expectedSubtotal: number }> = [
      { code: "HEMAT_3D", expectedSubtotal: 21000 },
      { code: "REGULER_2D", expectedSubtotal: 24000 },
      { code: "EKSPRES_1D", expectedSubtotal: 30000 },
      { code: "KILAT_5H", expectedSubtotal: 90000 },
      { code: "KILAT_1H", expectedSubtotal: 150000 },
    ];

    const createdByCode = new Map<string, { id: string; itemId: string }>();

    for (const c of cases) {
      const { order } = await createOnlineOrder(cust1Actor, {
        fulfillmentMode: "SELF_DROPOFF",
        paymentMethod: "CASH",
        turnaroundPackageCode: c.code,
        productionDate: openDateKey,
        phone: "081234560001",
        fragrancePreference: "Tanpa pewangi",
        items: [
          {
            serviceId: svcCuciLipatId,
            speedTier: "REGULAR",
            estimatedQty: 3.0,
          },
        ],
        nowOverride: morningNow,
      });

      expect(order.estimatedSubtotal).toBe(c.expectedSubtotal);
      expect(order.estimatedTotal).toBe(c.expectedSubtotal);
      expect(order.turnaroundCodeSnapshot).toBe(c.code);
      expect(order.turnaroundPricePerKgSnapshot).toBe(c.expectedSubtotal / 3);
      createdByCode.set(c.code, { id: order.id, itemId: order.items[0]!.id });
    }

    // 4b. Ubah tarif Kilat 1 Jam oleh admin menjadi Rp65.000/kg -> pesanan lama tetap Rp150.000, pesanan baru Rp195.000!
    await prisma.turnaroundPackage.update({
      where: { code: "KILAT_1H" },
      data: { pricePerKg: 65000 },
    });

    const oldKilat1 = createdByCode.get("KILAT_1H")!;
    await advanceOrderOperationalStage({
      orderId: oldKilat1.id,
      admin: adminActor,
      targetStatus: "RECEIVED_AT_STORE",
    });
    const weighedOld = await recordOrderWeighingAndQuote({
      orderId: oldKilat1.id,
      admin: adminActor,
      items: [{ orderItemId: oldKilat1.itemId, actualQty: 3.0 }],
      approveInStoreNow: true,
    });
    expect(weighedOld.quote.totalAmount).toBe(150000); // Snapshot lama tetap terjaga!

    // Pesanan baru memakai tarif baru Rp65.000/kg = Rp195.000
    const { order: newKilat1 } = await createOnlineOrder(cust2Actor, {
      fulfillmentMode: "SELF_DROPOFF",
      paymentMethod: "CASH",
      turnaroundPackageCode: "KILAT_1H",
      productionDate: openDateKey,
      phone: "081234560002",
      fragrancePreference: "Tanpa pewangi",
      items: [
        { serviceId: svcCuciLipatId, speedTier: "REGULAR", estimatedQty: 3.0 },
      ],
      nowOverride: morningNow,
    });
    expect(newKilat1.estimatedSubtotal).toBe(195000);

    // Kembalikan tarif demo Kilat 1 Jam ke Rp50.000
    await prisma.turnaroundPackage.update({
      where: { code: "KILAT_1H" },
      data: { pricePerKg: 50000 },
    });

    // 4c. Kilat 5 Jam mulai proses aktual pukul 10.00 WIB -> perkiraan siap tepat pukul 15.00 WIB
    const kilat5 = createdByCode.get("KILAT_5H")!;
    await advanceOrderOperationalStage({
      orderId: kilat5.id,
      admin: adminActor,
      targetStatus: "RECEIVED_AT_STORE",
    });
    await recordOrderWeighingAndQuote({
      orderId: kilat5.id,
      admin: adminActor,
      items: [{ orderItemId: kilat5.itemId, actualQty: 3.0 }],
      approveInStoreNow: true,
    });
    const start10am = storeWallTimeToUtc(openDateKey, "10:00", "Asia/Jakarta");
    const started = await advanceOrderOperationalStage({
      orderId: kilat5.id,
      admin: adminActor,
      targetStatus: "IN_PROCESS",
      productionStartedAtOverride: start10am,
    });
    expect(started.estimatedReadyAtStoreAt).toBeTruthy();
    expect(getStoreDateKey(started.estimatedReadyAtStoreAt!, "Asia/Jakarta")).toBe(
      openDateKey
    );
    expect(getStoreTimeHHMM(started.estimatedReadyAtStoreAt!, "Asia/Jakarta")).toBe(
      "15:00"
    );

    // 4d. Uji slot produksi Kilat 1 Jam PENUH -> menawarkan slot berikutnya & alternatif paket lengkap dengan harga
    const kilat1Pkg = await prisma.turnaroundPackage.findUniqueOrThrow({
      where: { code: "KILAT_1H" },
    });
    await prisma.productionSlot.updateMany({
      where: { packageId: kilat1Pkg.id, slotDate: openDateKey },
      data: { usedCount: kilat1Pkg.slotQuota },
    });

    const fullCheck = await checkTurnaroundAvailability({
      packageCode: "KILAT_1H",
      serviceIds: [svcCuciLipatId],
      estimatedWeightKg: 3.0,
      requestedDate: openDateKey,
      now: morningNow,
    });
    expect(fullCheck.available).toBe(false);
    expect(fullCheck.reasonCode).toBe("SLOT_FULL");
    expect(fullCheck.nextSlots.length).toBeGreaterThan(0);
    expect(fullCheck.alternativePackages.some((a) => a.code === "REGULER_2D" && a.estimatedSubtotal === 24000)).toBe(true);

    // 4e. Uji pesanan menjelang toko tutup (19:30 saat toko tutup 20:00 -> kurang dari 1 jam / lewat cutoff 19:00)
    const lateEvening = storeWallTimeToUtc(openDateKey, "19:30", "Asia/Jakarta");
    const closingCheck = await checkTurnaroundAvailability({
      packageCode: "KILAT_1H",
      serviceIds: [svcCuciLipatId],
      estimatedWeightKg: 3.0,
      requestedDate: openDateKey,
      now: lateEvening,
    });
    expect(closingCheck.available).toBe(false);
    expect(closingCheck.reasonCode).toBe("PAST_CUTOFF_OR_CLOSING");
    expect(closingCheck.nextSlots.length).toBeGreaterThan(0);
    expect(closingCheck.alternativePackages.length).toBeGreaterThan(0);

    // 4f. Uji melebihi batas berat Kilat 1 Jam (maks 5 kg, diminta 7 kg)
    const overweightCheck = await checkTurnaroundAvailability({
      packageCode: "KILAT_1H",
      serviceIds: [svcCuciLipatId],
      estimatedWeightKg: 7.0,
      requestedDate: openDateKey,
      now: morningNow,
    });
    expect(overweightCheck.available).toBe(false);
    expect(overweightCheck.reasonCode).toBe("OVER_MAX_WEIGHT");
  });
});
