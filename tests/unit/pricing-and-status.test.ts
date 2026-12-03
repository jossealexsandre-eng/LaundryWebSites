import { describe, expect, it } from "vitest";
import {
  buildDifferenceExplanation,
  calculateOrderPricing,
  multiplyQtyByRupiahHalfUp,
} from "@/lib/domain/pricing";
import { mapMidtransStatus } from "@/lib/domain/midtrans";
import { assertLaundryTransition, canStartWashing } from "@/lib/domain/status";
import {
  computeEstimatedReadyAt,
  DEFAULT_TURNAROUND_PACKAGES,
  storeWallTimeToUtc,
} from "@/lib/domain/turnaround";
import { getStoreDateKey, getStoreTimeHHMM } from "@/lib/format";
import {
  buildOrderWhatsAppHref,
  normalizeWhatsAppPhone,
} from "@/lib/whatsapp";

describe("Domain Pricing (Single Source of Truth)", () => {
  it("menghitung contoh demo persis Rp34.000 estimasi -> Rp38.000 aktual dan menjelaskan selisih 0,50 kg", () => {
    const estimated = calculateOrderPricing({
      fulfillmentMode: "PICKUP_DELIVERY",
      pickupFee: 4000,
      deliveryFee: 6000,
      lines: [
        {
          lineId: "l1",
          serviceId: "svc-cuci-lipat",
          serviceName: "Cuci Lipat",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 2.4,
        },
      ],
    });

    expect(estimated.subtotal).toBe(24000);
    expect(estimated.pickupFee).toBe(4000);
    expect(estimated.deliveryFee).toBe(6000);
    expect(estimated.total).toBe(34000);
    expect(estimated.lines[0]?.minimumApplied).toBe(true);
    expect(estimated.lines[0]?.billableQty).toBe(3.0);

    const actual = calculateOrderPricing({
      fulfillmentMode: "PICKUP_DELIVERY",
      pickupFee: 4000,
      deliveryFee: 6000,
      lines: [
        {
          lineId: "l1",
          serviceId: "svc-cuci-lipat",
          serviceName: "Cuci Lipat",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 3.5,
        },
      ],
    });

    expect(actual.subtotal).toBe(28000);
    expect(actual.total).toBe(38000);

    const diff = buildDifferenceExplanation({ estimated, actual });
    expect(diff.differenceAmount).toBe(4000);
    expect(diff.explanation).toContain("Rp4.000");
    expect(diff.explanation).toContain("0,50 kg");
  });

  it("menghitung jalur antar-ambil sendiri di gerai 3,50 kg = Rp28.000 tanpa ongkir", () => {
    const res = calculateOrderPricing({
      fulfillmentMode: "SELF_DROPOFF",
      pickupFee: 4000,
      deliveryFee: 6000,
      lines: [
        {
          lineId: "l1",
          serviceName: "Cuci Lipat",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 3.5,
        },
      ],
    });

    expect(res.pickupFee).toBe(0);
    expect(res.deliveryFee).toBe(0);
    expect(res.total).toBe(28000);
  });

  it("menggabungkan baris kiloan bertarif sama sebelum menerapkan minimum layanan", () => {
    const res = calculateOrderPricing({
      fulfillmentMode: "SELF_DROPOFF",
      lines: [
        {
          lineId: "a",
          serviceName: "Cuci Lipat (Putih)",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 1.8,
        },
        {
          lineId: "b",
          serviceName: "Cuci Lipat (Warna)",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 1.7,
        },
      ],
    });

    // Total 3.50 kg >= 3.00 kg min -> Rp28.000 (bukan 3.00 + 3.00 = Rp48.000)
    expect(res.kiloanGroups).toHaveLength(1);
    expect(res.kiloanGroups[0]?.combinedRawQty).toBe(3.5);
    expect(res.kiloanGroups[0]?.minimumApplied).toBe(false);
    expect(res.subtotal).toBe(28000);
    expect(res.total).toBe(28000);
  });

  it("menghitung pesanan satuan dan gabungan kiloan + satuan dengan akurat", () => {
    const res = calculateOrderPricing({
      fulfillmentMode: "PICKUP_DELIVERY",
      pickupFee: 4000,
      deliveryFee: 6000,
      lines: [
        {
          lineId: "kg1",
          serviceName: "Cuci Lipat",
          pricingUnit: "KG",
          unitPrice: 8000,
          minimumQty: 3.0,
          qty: 2.0,
        },
        {
          lineId: "it1",
          serviceName: "Bed Cover",
          pricingUnit: "ITEM",
          unitPrice: 25000,
          minimumQty: 1.0,
          qty: 2,
        },
      ],
    });

    expect(res.subtotal).toBe(24000 + 50000);
    expect(res.total).toBe(84000);
  });

  it("menerapkan pembulatan setengah ke atas (half-up) pada subtotal rupiah", () => {
    // 0.50 * Rp1 = 0.5 -> dibulatkan ke atas menjadi 1
    expect(multiplyQtyByRupiahHalfUp(50, 1)).toBe(1);
    // 0.49 * Rp1 = 0.49 -> dibulatkan menjadi 0
    expect(multiplyQtyByRupiahHalfUp(49, 1)).toBe(0);
    // 1.25 * Rp7.501 = 9376.25 -> 9376; 1.25 * Rp7.502 = 9377.5 -> 9378
    expect(multiplyQtyByRupiahHalfUp(125, 7502)).toBe(9378);
  });
});

describe("Status Machine & Midtrans Mapping", () => {
  it("menahan proses cuci pesanan digital sebelum dana terverifikasi, namun mengizinkan tunai", () => {
    expect(
      canStartWashing({
        laundryStatus: "APPROVED",
        paymentMethod: "DIGITAL",
        paymentStatus: "AWAITING_DIGITAL_PAYMENT",
      }).ok
    ).toBe(false);

    expect(
      canStartWashing({
        laundryStatus: "APPROVED",
        paymentMethod: "DIGITAL",
        paymentStatus: "PAID_DIGITAL",
      }).ok
    ).toBe(true);

    expect(
      canStartWashing({
        laundryStatus: "APPROVED",
        paymentMethod: "CASH",
        paymentStatus: "UNPAID_CASH",
      }).ok
    ).toBe(true);
  });

  it("menolak transisi status melompat yang tidak sah", () => {
    expect(() => assertLaundryTransition("SUBMITTED", "IN_PROCESS")).toThrow();
    expect(() =>
      assertLaundryTransition("SUBMITTED", "PICKUP_CONFIRMED")
    ).not.toThrow();
  });

  it("memetakan status Midtrans termasuk fraud_status kartu", () => {
    expect(mapMidtransStatus("settlement").attemptStatus).toBe("PAID");
    expect(mapMidtransStatus("capture", "accept").attemptStatus).toBe("PAID");
    expect(mapMidtransStatus("capture", "challenge").attemptStatus).toBe(
      "PENDING"
    );
    expect(mapMidtransStatus("capture", "deny").attemptStatus).toBe("DENIED");
    expect(mapMidtransStatus("pending").attemptStatus).toBe("PENDING");
    expect(mapMidtransStatus("expire").attemptStatus).toBe("EXPIRED");
    expect(mapMidtransStatus("cancel").attemptStatus).toBe("CANCELLED");
    expect(mapMidtransStatus("refund").isRefundOrAdjustment).toBe(true);
  });
});

describe("Pilih Waktu Pengerjaan (5 Paket & Estimasi Operasional)", () => {
  it("menghitung 3 kg sebelum ongkir tepat Rp21.000, Rp24.000, Rp30.000, Rp90.000, dan Rp150.000", () => {
    const expected: Record<string, number> = {
      HEMAT_3D: 21000,
      REGULER_2D: 24000,
      EKSPRES_1D: 30000,
      KILAT_5H: 90000,
      KILAT_1H: 150000,
    };

    for (const pkg of DEFAULT_TURNAROUND_PACKAGES) {
      const calc = calculateOrderPricing({
        fulfillmentMode: "PICKUP_DELIVERY",
        pickupFee: 4000,
        deliveryFee: 6000,
        lines: [
          {
            lineId: pkg.code,
            serviceName: "Cuci Lipat",
            pricingUnit: "KG",
            unitPrice: pkg.pricePerKg,
            minimumQty: 3.0,
            qty: 3.0,
          },
        ],
      });
      expect(calc.subtotal).toBe(expected[pkg.code]);
      expect(calc.pickupFee).toBe(4000);
      expect(calc.deliveryFee).toBe(6000);
      expect(calc.total).toBe(expected[pkg.code]! + 10000);
    }
  });

  it("menjaga layanan per potong (Bed Cover) tetap memakai tarif katalog saat digabung kiloan Kilat 1 Jam", () => {
    const calc = calculateOrderPricing({
      fulfillmentMode: "SELF_DROPOFF",
      lines: [
        {
          lineId: "kg",
          serviceName: "Cuci Lipat",
          pricingUnit: "KG",
          unitPrice: 50000, // Kilat 1 Jam
          minimumQty: 3.0,
          qty: 3.0,
        },
        {
          lineId: "item",
          serviceName: "Bed Cover",
          pricingUnit: "ITEM",
          unitPrice: 25000, // Tetap tarif katalog per potong
          minimumQty: 1.0,
          qty: 1,
        },
      ],
    });
    expect(calc.subtotal).toBe(150000 + 25000);
  });

  it("menghitung Kilat 5 Jam mulai pukul 10.00 WIB siap tepat pukul 15.00 WIB saat gerai buka", () => {
    const schedule = {
      timezone: "Asia/Jakarta",
      operatingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        isOpen: true,
        openTime: "08:00",
        closeTime: "20:00",
      })),
      holidays: [],
    };
    const startAt = storeWallTimeToUtc("2026-11-25", "10:00", "Asia/Jakarta");
    const readyAt = computeEstimatedReadyAt({
      startAt,
      durationUnit: "HOURS",
      durationValue: 5,
      schedule,
    });
    expect(getStoreDateKey(readyAt, "Asia/Jakarta")).toBe("2026-11-25");
    expect(getStoreTimeHHMM(readyAt, "Asia/Jakarta")).toBe("15:00");
  });

  it("paket harian melewati hari tutup / hari libur toko", () => {
    const schedule = {
      timezone: "Asia/Jakarta",
      operatingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        isOpen: dayOfWeek !== 0, // Minggu tutup
        openTime: "08:00",
        closeTime: "20:00",
      })),
      holidays: [{ holidayDate: "2026-11-26", reason: "Libur Demo" }],
    };
    // Mulai Rabu 25 Nov 10:00, Reguler 2 Hari: 26 Nov libur -> hitung 27 Nov (hari 1), 28 Nov (hari 2)
    const startAt = storeWallTimeToUtc("2026-11-25", "10:00", "Asia/Jakarta");
    const readyAt = computeEstimatedReadyAt({
      startAt,
      durationUnit: "DAYS",
      durationValue: 2,
      schedule,
    });
    expect(getStoreDateKey(readyAt, "Asia/Jakarta")).toBe("2026-11-28");
    expect(getStoreTimeHHMM(readyAt, "Asia/Jakarta")).toBe("10:00");
  });
});

describe("Notifikasi WhatsApp 1-klik Cleanly", () => {
  it("menormalisasi nomor ponsel Indonesia 08xx/+62xx ke format 62xx", () => {
    expect(normalizeWhatsAppPhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsAppPhone("+62 813 9988 7766")).toBe("6281399887766");
    expect(normalizeWhatsAppPhone("8120001122")).toBe("628120001122");
  });

  it("membuat tautan wa.me dengan detail tagihan timbang dan tautan persetujuan", () => {
    const href = buildOrderWhatsAppHref("081234560001", "WEIGH_QUOTE", {
      storeName: "Cleanly",
      orderNumber: "CLN-20261128-TEST01",
      orderId: "ord_123",
      customerName: "Siti Rahma",
      laundryStatus: "AWAITING_APPROVAL",
      paymentStatus: "PENDING_APPROVAL",
      paymentMethod: "CASH",
      fulfillmentMode: "PICKUP_DELIVERY",
      turnaroundName: "Reguler · 2 Hari",
      finalTotal: 38000,
      estimatedTotal: 34000,
      estimatedReadyAt: "2026-11-30T05:00:00.000Z",
      timezone: "Asia/Jakarta",
      origin: "http://localhost:3000",
      trackingToken: "tok_abc",
      itemsSummary: "Cuci Lipat 3,50 kg",
    });

    expect(href).toContain("https://wa.me/6281234560001?text=");
    const decoded = decodeURIComponent(href!.split("?text=")[1]!);
    expect(decoded).toContain("CLN-20261128-TEST01");
    expect(decoded).toContain("Rp38.000");
    expect(decoded).toContain("http://localhost:3000/akun/pesanan/ord_123");
  });
});
