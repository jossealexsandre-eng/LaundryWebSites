"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, MapPinOff, Search } from "lucide-react";
import { formatDateKeyID, formatRupiah } from "@/lib/format";
import { saveBookingDraft } from "@/lib/draft-storage";

interface AreaCheckResult {
  query: string;
  covered: boolean;
  message?: string;
  storeAddress?: string;
  allowSelfDropoff?: boolean;
  zone?: {
    id: string;
    name: string;
    kelurahanList: string;
    postalCodes: string;
    pickupFee: number;
    deliveryFee: number;
  };
  nearestSlots?: Array<{
    id: string;
    slotDate: string;
    startTime: string;
    endTime: string;
    remaining: number;
  }>;
}

export function AreaChecker({ compact = false }: { compact?: boolean }) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AreaCheckResult | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError("Masukkan nama kelurahan atau kode pos terlebih dahulu.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/public/area-check?q=${encodeURIComponent(trimmed)}`
      );
      const data = (await res.json()) as AreaCheckResult & { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal memeriksa cakupan area.");
      } else {
        setResult(data);
      }
    } catch {
      setError("Koneksi terputus saat memeriksa wilayah. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`rounded-2xl bg-[var(--white)] ${
        compact
          ? "p-5 shadow-[0_10px_28px_rgba(47,65,86,0.07)]"
          : "p-6 sm:p-7 border border-[var(--navy)]/10"
      }`}
    >
      <form onSubmit={handleCheck} className="space-y-3" noValidate>
        <label
          htmlFor="cek-area-input"
          className="block text-sm font-semibold text-[var(--navy)]"
        >
          Periksa kelurahan atau kode pos Anda
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[var(--teal)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="cek-area-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Contoh: Bangka, Kemang, atau 12730"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)] text-base placeholder:text-[var(--navy)]/50"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary shrink-0"
          >
            {loading ? "Memeriksa..." : "Cek area"}
          </button>
        </div>
      </form>

      <div aria-live="polite" className="mt-4">
        {error ? (
          <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        ) : null}

        {result && result.covered && result.zone ? (
          <div className="rounded-lg bg-[var(--beige)] border border-[var(--teal)]/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="w-5 h-5 text-[var(--teal)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-[var(--navy)]">
                  Termasuk cakupan: {result.zone.name}
                </p>
                <p className="text-sm text-[var(--navy)] mt-0.5">
                  Ongkos jemput{" "}
                  <strong className="tabular-nums">
                    {formatRupiah(result.zone.pickupFee)}
                  </strong>{" "}
                  · Ongkos antar{" "}
                  <strong className="tabular-nums">
                    {formatRupiah(result.zone.deliveryFee)}
                  </strong>
                </p>
              </div>
            </div>

            {result.nearestSlots && result.nearestSlots.length > 0 ? (
              <div className="pt-2 border-t border-[var(--navy)]/10">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)] mb-2">
                  Slot penjemputan terdekat yang tersedia
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {result.nearestSlots.slice(0, 2).map((slot) => (
                    <Link
                      key={slot.id}
                      href={`/pesan?mode=PICKUP_DELIVERY&zoneId=${encodeURIComponent(result.zone!.id)}&slotId=${encodeURIComponent(slot.id)}&date=${encodeURIComponent(slot.slotDate)}`}
                      onClick={() =>
                        saveBookingDraft({
                          fulfillmentMode: "PICKUP_DELIVERY",
                          zoneId: result.zone!.id,
                          slotId: slot.id,
                          slotDate: slot.slotDate,
                        })
                      }
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[var(--white)] border border-[var(--navy)]/15 hover:border-[var(--teal)] text-sm text-[var(--navy)] transition-colors"
                    >
                      <span>
                        <span className="block font-semibold">
                          {formatDateKeyID(slot.slotDate)}
                        </span>
                        <span className="tabular-nums">
                          {slot.startTime}–{slot.endTime} · sisa {slot.remaining}
                        </span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-[var(--teal)] shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--navy)]">
                Slot hari ini sudah penuh. Lanjutkan ke halaman pemesanan untuk
                memilih tanggal berikutnya.
              </p>
            )}
          </div>
        ) : null}

        {result && !result.covered ? (
          <div className="rounded-lg bg-[var(--beige)] border border-[var(--navy)]/20 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <MapPinOff
                className="w-5 h-5 text-[var(--navy)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-[var(--navy)]">
                  Di luar cakupan antar-jemput
                </p>
                <p className="text-sm text-[var(--navy)] mt-1">
                  {result.message}
                </p>
                {result.storeAddress ? (
                  <p className="text-sm text-[var(--navy)] mt-1">
                    Lokasi gerai: <strong>{result.storeAddress}</strong>
                  </p>
                ) : null}
              </div>
            </div>
            {result.allowSelfDropoff ? (
              <Link
                href="/pesan?mode=SELF_DROPOFF"
                onClick={() =>
                  saveBookingDraft({ fulfillmentMode: "SELF_DROPOFF" })
                }
                className="btn-secondary w-full sm:w-auto text-sm"
              >
                Pesan jalur antar & ambil di gerai (Rp0 ongkir)
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
