"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Clock, Scale, Sparkles } from "lucide-react";
import type { CatalogServiceItem } from "@/components/PriceCalculator";
import { saveBookingDraft } from "@/lib/draft-storage";
import { formatQty, formatRupiah } from "@/lib/format";

export function ServiceListInteractive({
  services,
}: {
  services: CatalogServiceItem[];
}) {
  const [selectedId, setSelectedId] = useState<string>(services[0]?.id || "");
  const selected = services.find((s) => s.id === selectedId) || services[0];

  if (!services.length) {
    return (
      <p className="text-sm text-[var(--navy)] bg-[var(--beige)] rounded-lg p-5">
        Daftar layanan sedang disiapkan oleh gerai.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div
        role="list"
        aria-label="Daftar layanan aktif"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {services.map((svc) => {
          const isSelected = svc.id === selected?.id;
          return (
            <button
              key={svc.id}
              type="button"
              onClick={() => setSelectedId(svc.id)}
              aria-pressed={isSelected}
              className={`card-editorial text-left rounded-2xl p-6 border cursor-pointer ${
                isSelected
                  ? "bg-[var(--sky)]/45 border-[var(--teal)] shadow-[0_10px_26px_rgba(47,65,86,0.07)]"
                  : "bg-[var(--white)] border-[var(--navy)]/10 hover:bg-[var(--beige)]/50 hover:border-[var(--teal)]/40"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-heading text-lg font-bold text-[var(--navy)]">
                  {svc.name}
                </h3>
                <span className="font-heading font-bold text-base text-[var(--navy)] tabular-nums shrink-0">
                  {formatRupiah(svc.priceAmount)}
                  <span className="text-xs font-normal">
                    /{svc.pricingUnit === "KG" ? "kg" : "ptg"}
                  </span>
                </span>
              </div>
              <p className="mt-2 text-sm text-[var(--navy)] line-clamp-2">
                {svc.description}
              </p>
              <div className="mt-4 pt-3 border-t border-[var(--navy)]/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[var(--navy)]">
                <span className="inline-flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-[var(--teal)]" />
                  Min. {formatQty(svc.minimumQty, svc.pricingUnit)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[var(--teal)]" />
                  Estimasi {svc.estimatedHours} jam
                </span>
                {svc.expressAvailable && svc.expressHours ? (
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--teal)]" />
                    Ekspres {svc.expressHours} jam
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Panel rincian layanan terpilih */}
      {selected ? (
        <div className="rounded-2xl bg-[var(--beige)]/75 p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-heading text-xl font-bold text-[var(--navy)]">
                {selected.name}
              </h3>
              <span className="font-heading text-base font-bold text-[var(--teal)] tabular-nums">
                {formatRupiah(selected.priceAmount)}/
                {selected.pricingUnit === "KG" ? "kg" : "potong"}
              </span>
            </div>
            <p className="text-sm text-[var(--navy)]/85 leading-relaxed">
              {selected.description} Min.{" "}
              <strong>{formatQty(selected.minimumQty, selected.pricingUnit)}</strong>{" "}
              · Estimasi <strong>{selected.estimatedHours} jam</strong>
              {selected.expressAvailable && selected.expressPriceAmount
                ? ` · Ekspres ${formatRupiah(selected.expressPriceAmount)}/${selected.pricingUnit === "KG" ? "kg" : "ptg"} (${selected.expressHours ?? 24} jam).`
                : "."}
            </p>
          </div>
          <Link
            href={`/pesan?service=${encodeURIComponent(selected.slug)}`}
            onClick={() =>
              saveBookingDraft({
                items: [
                  {
                    serviceId: selected.id,
                    speedTier: "REGULAR",
                    estimatedQty: selected.minimumQty,
                  },
                ],
              })
            }
            className="btn-primary shrink-0"
          >
            Pesan {selected.name}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
