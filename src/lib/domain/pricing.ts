import { formatQty, formatRupiah, formatWeight } from "@/lib/format";

export type PricingUnitType = "KG" | "ITEM";
export type FulfillmentModeType = "PICKUP_DELIVERY" | "SELF_DROPOFF";
export type SpeedTierType = "REGULAR" | "EXPRESS";

export interface PricingLineInput {
  lineId?: string;
  serviceId?: string | null;
  serviceName: string;
  pricingUnit: PricingUnitType;
  speedTier?: SpeedTierType;
  unitPrice: number; // rupiah bulat
  minimumQty: number; // decimal e.g. 3.00 for KG, 1.00 for ITEM
  qty: number; // estimated or actual decimal qty
}

export interface CalculatedPricingLine {
  lineId: string;
  serviceId: string | null;
  serviceName: string;
  pricingUnit: PricingUnitType;
  speedTier: SpeedTierType;
  unitPrice: number;
  minimumQty: number;
  rawQty: number;
  billableQty: number;
  minimumApplied: boolean;
  groupedRateKey: string | null;
  lineTotal: number;
}

export interface PricingGroupSummary {
  groupKey: string;
  unitPrice: number;
  minimumQty: number;
  combinedRawQty: number;
  billableQty: number;
  minimumApplied: boolean;
  groupTotal: number;
  serviceNames: string[];
}

export interface PricingCalculationResult {
  lines: CalculatedPricingLine[];
  kiloanGroups: PricingGroupSummary[];
  subtotal: number;
  pickupFee: number;
  deliveryFee: number;
  extraFee: number;
  extraFeeNote: string | null;
  total: number;
}

/**
 * Exact half-up rounding for `(qty * unitPrice)` using integer hundredths of qty.
 * Example: qty=2.40 (240), unitPrice=8000 => 1920000 / 100 => 19200.
 * Example: qty=0.50 (50), unitPrice=1 => (50 + 50) / 100 => 1 (half rounds up).
 */
export function toHundredths(qty: number): number {
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error("Jumlah berat/potong harus berupa angka positif.");
  }
  return Math.round(qty * 100);
}

export function fromHundredths(hundredths: number): number {
  return hundredths / 100;
}

export function multiplyQtyByRupiahHalfUp(
  qtyHundredths: number,
  unitPriceRupiah: number
): number {
  const scaled = qtyHundredths * Math.round(unitPriceRupiah);
  return Math.floor((scaled + 50) / 100);
}

/**
 * Single source of truth for pricing calculation used across:
 * - Public price calculator
 * - Checkout & booking
 * - Weighing & quote versions
 * - Printable receipts
 * - Owner financial reports
 *
 * Rules from specification:
 * 1. Merge lines with the same kiloan rate (`pricingUnit === "KG"` and same `unitPrice`)
 *    within one order BEFORE applying service minimum weight.
 * 2. For kiloan: `max(actualWeight, minimumWeight) * pricePerKg`.
 * 3. For item (`ITEM`): `qty * pricePerItem` (each item minimum validated >= minimumQty).
 * 4. Add pickupFee and deliveryFee once each when `fulfillmentMode === "PICKUP_DELIVERY"`.
 * 5. Round each subtotal to nearest rupiah using half-up rule.
 */
export function calculateOrderPricing(params: {
  lines: PricingLineInput[];
  fulfillmentMode: FulfillmentModeType;
  pickupFee?: number;
  deliveryFee?: number;
  extraFee?: number;
  extraFeeNote?: string | null;
}): PricingCalculationResult {
  if (!params.lines.length) {
    throw new Error("Minimal satu layanan harus dipilih.");
  }

  const pickupFee =
    params.fulfillmentMode === "PICKUP_DELIVERY"
      ? Math.max(0, Math.round(params.pickupFee ?? 0))
      : 0;
  const deliveryFee =
    params.fulfillmentMode === "PICKUP_DELIVERY"
      ? Math.max(0, Math.round(params.deliveryFee ?? 0))
      : 0;
  const extraFee = Math.max(0, Math.round(params.extraFee ?? 0));
  const extraFeeNote = params.extraFeeNote?.trim() || null;

  // Group KG lines sharing the same kiloan rate (`unitPrice`)
  const kgGroups = new Map<
    string,
    {
      indices: number[];
      unitPrice: number;
      minimumQtyHundredths: number;
      combinedRawHundredths: number;
      serviceNames: Set<string>;
    }
  >();

  params.lines.forEach((line, idx) => {
    const qtyH = toHundredths(line.qty);
    if (qtyH <= 0) {
      throw new Error(`Jumlah untuk ${line.serviceName} harus lebih dari 0.`);
    }
    if (line.pricingUnit === "KG") {
      const unitPrice = Math.max(0, Math.round(line.unitPrice));
      const groupKey = `KG:${unitPrice}`;
      const minH = toHundredths(line.minimumQty);
      const existing = kgGroups.get(groupKey);
      if (existing) {
        existing.indices.push(idx);
        existing.combinedRawHundredths += qtyH;
        existing.minimumQtyHundredths = Math.max(
          existing.minimumQtyHundredths,
          minH
        );
        existing.serviceNames.add(line.serviceName);
      } else {
        kgGroups.set(groupKey, {
          indices: [idx],
          unitPrice,
          minimumQtyHundredths: minH,
          combinedRawHundredths: qtyH,
          serviceNames: new Set([line.serviceName]),
        });
      }
    }
  });

  const calculatedLines: CalculatedPricingLine[] = new Array(
    params.lines.length
  );
  const kiloanGroups: PricingGroupSummary[] = [];

  // Process KG groups first so total across merged lines respects combined minimum
  for (const [groupKey, group] of kgGroups.entries()) {
    const billableGroupH = Math.max(
      group.combinedRawHundredths,
      group.minimumQtyHundredths
    );
    const minimumApplied =
      group.combinedRawHundredths < group.minimumQtyHundredths;
    const groupTotal = multiplyQtyByRupiahHalfUp(
      billableGroupH,
      group.unitPrice
    );

    kiloanGroups.push({
      groupKey,
      unitPrice: group.unitPrice,
      minimumQty: fromHundredths(group.minimumQtyHundredths),
      combinedRawQty: fromHundredths(group.combinedRawHundredths),
      billableQty: fromHundredths(billableGroupH),
      minimumApplied,
      groupTotal,
      serviceNames: Array.from(group.serviceNames),
    });

    // Allocate group billable qty & rupiah subtotal deterministically across its member lines
    // so sum(line.lineTotal) === groupTotal exactly!
    let remainingTotal = groupTotal;
    let remainingBillableH = billableGroupH;

    group.indices.forEach((lineIdx, pos) => {
      const src = params.lines[lineIdx]!;
      const rawH = toHundredths(src.qty);
      const isLast = pos === group.indices.length - 1;

      let lineBillableH: number;
      let lineTotal: number;

      if (isLast) {
        lineBillableH = remainingBillableH;
        lineTotal = remainingTotal;
      } else if (!minimumApplied) {
        lineBillableH = rawH;
        lineTotal = multiplyQtyByRupiahHalfUp(rawH, group.unitPrice);
      } else {
        // Proportional allocation of billable weight & rupiah when minimum lifts multiple same-rate rows
        lineBillableH = Math.floor(
          (billableGroupH * rawH + Math.floor(group.combinedRawHundredths / 2)) /
            group.combinedRawHundredths
        );
        lineTotal = Math.floor(
          (groupTotal * rawH + Math.floor(group.combinedRawHundredths / 2)) /
            group.combinedRawHundredths
        );
      }

      remainingBillableH -= lineBillableH;
      remainingTotal -= lineTotal;

      calculatedLines[lineIdx] = {
        lineId: src.lineId ?? `line-${lineIdx}`,
        serviceId: src.serviceId ?? null,
        serviceName: src.serviceName,
        pricingUnit: "KG",
        speedTier: src.speedTier ?? "REGULAR",
        unitPrice: group.unitPrice,
        minimumQty: fromHundredths(group.minimumQtyHundredths),
        rawQty: fromHundredths(rawH),
        billableQty: fromHundredths(lineBillableH),
        minimumApplied,
        groupedRateKey: groupKey,
        lineTotal,
      };
    });
  }

  // Process ITEM lines independently: jumlah potong x tarif per potong
  params.lines.forEach((src, idx) => {
    if (src.pricingUnit !== "ITEM") return;
    const rawH = toHundredths(src.qty);
    const minH = toHundredths(src.minimumQty);
    const unitPrice = Math.max(0, Math.round(src.unitPrice));
    const billableH = Math.max(rawH, minH);
    const minimumApplied = rawH < minH;
    const lineTotal = multiplyQtyByRupiahHalfUp(billableH, unitPrice);

    calculatedLines[idx] = {
      lineId: src.lineId ?? `line-${idx}`,
      serviceId: src.serviceId ?? null,
      serviceName: src.serviceName,
      pricingUnit: "ITEM",
      speedTier: src.speedTier ?? "REGULAR",
      unitPrice,
      minimumQty: fromHundredths(minH),
      rawQty: fromHundredths(rawH),
      billableQty: fromHundredths(billableH),
      minimumApplied,
      groupedRateKey: null,
      lineTotal,
    };
  });

  const subtotal = calculatedLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const total = subtotal + pickupFee + deliveryFee + extraFee;

  return {
    lines: calculatedLines,
    kiloanGroups,
    subtotal,
    pickupFee,
    deliveryFee,
    extraFee,
    extraFeeNote,
    total,
  };
}

/**
 * Generates clear, customer-friendly Bahasa Indonesia explanation comparing
 * estimated calculation vs actual weighed quote.
 */
export function buildDifferenceExplanation(params: {
  estimated: PricingCalculationResult;
  actual: PricingCalculationResult;
  customNote?: string | null;
}): { differenceAmount: number; explanation: string } {
  const diff = params.actual.total - params.estimated.total;
  const reasons: string[] = [];

  for (const actualGroup of params.actual.kiloanGroups) {
    const estGroup = params.estimated.kiloanGroups.find(
      (g) => g.groupKey === actualGroup.groupKey
    );
    const estBillable = estGroup?.billableQty ?? 0;
    const deltaBillableH =
      toHundredths(actualGroup.billableQty) - toHundredths(estBillable);
    const names = actualGroup.serviceNames.join(" + ");

    if (deltaBillableH > 0) {
      const deltaKg = fromHundredths(deltaBillableH);
      const deltaRp = multiplyQtyByRupiahHalfUp(
        deltaBillableH,
        actualGroup.unitPrice
      );
      if (estGroup?.minimumApplied && !actualGroup.minimumApplied) {
        reasons.push(
          `Kenaikan ${formatRupiah(deltaRp)} pada ${names} berasal dari berat aktual ${formatWeight(actualGroup.combinedRawQty)} (${formatWeight(deltaKg)} di atas berat minimum ${formatWeight(actualGroup.minimumQty)}).`
        );
      } else {
        reasons.push(
          `Kenaikan ${formatRupiah(deltaRp)} pada ${names} berasal dari selisih berat aktual ${formatWeight(actualGroup.combinedRawQty)} dibanding estimasi tertagih ${formatWeight(estBillable)} (+${formatWeight(deltaKg)}).`
        );
      }
    } else if (deltaBillableH < 0) {
      const deltaKg = fromHundredths(Math.abs(deltaBillableH));
      const deltaRp = multiplyQtyByRupiahHalfUp(
        Math.abs(deltaBillableH),
        actualGroup.unitPrice
      );
      reasons.push(
        `Pengurangan ${formatRupiah(deltaRp)} pada ${names} karena berat aktual ${formatWeight(actualGroup.combinedRawQty)} lebih ringan ${formatWeight(deltaKg)} dari estimasi.`
      );
    } else if (actualGroup.minimumApplied) {
      reasons.push(
        `Berat aktual ${names} tercatat ${formatWeight(actualGroup.combinedRawQty)} sehingga tetap menggunakan tarif minimum ${formatWeight(actualGroup.minimumQty)}.`
      );
    }
  }

  for (const actualLine of params.actual.lines) {
    if (actualLine.pricingUnit !== "ITEM") continue;
    const estLine = params.estimated.lines.find(
      (l) => l.lineId === actualLine.lineId
    );
    const estQty = estLine?.billableQty ?? 0;
    if (toHundredths(actualLine.billableQty) !== toHundredths(estQty)) {
      const lineDiff = actualLine.lineTotal - (estLine?.lineTotal ?? 0);
      reasons.push(
        `${actualLine.serviceName} berubah dari ${formatQty(estQty, "ITEM")} menjadi ${formatQty(actualLine.billableQty, "ITEM")} (${lineDiff >= 0 ? "+" : ""}${formatRupiah(lineDiff)}).`
      );
    }
  }

  if (params.actual.extraFee > 0) {
    reasons.push(
      `Biaya tambahan ${formatRupiah(params.actual.extraFee)}${params.actual.extraFeeNote ? ` (${params.actual.extraFeeNote})` : ""}.`
    );
  }

  if (params.customNote?.trim()) {
    reasons.push(`Catatan gerai: ${params.customNote.trim()}.`);
  }

  if (reasons.length === 0) {
    reasons.push(
      diff === 0
        ? "Hasil timbang aktual sesuai dengan estimasi awal, tidak ada perubahan nominal."
        : `Terdapat penyesuaian total sebesar ${diff > 0 ? "+" : ""}${formatRupiah(diff)} sesuai hasil penimbangan aktual.`
    );
  }

  return {
    differenceAmount: diff,
    explanation: reasons.join(" "),
  };
}
