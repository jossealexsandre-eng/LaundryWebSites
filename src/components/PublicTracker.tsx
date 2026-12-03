"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Search } from "lucide-react";
import { formatDateTimeID } from "@/lib/format";

interface PublicTrackData {
  storeName: string;
  timezone: string;
  orderNumber: string;
  fulfillmentMode: string;
  turnaroundName?: string | null;
  laundryStatus: string;
  laundryStatusLabel: string;
  paymentStatus: string;
  paymentStatusLabel: string;
  estimatedReadyAtStoreAt?: string | null;
  estimatedCompletionAt: string | null;
  deliveryWindow?: {
    scheduledDate: string;
    windowStart: string | null;
    windowEnd: string | null;
  } | null;
  updatedAt: string;
  timeline: Array<{
    stage: string;
    message: string;
    at: string;
  }>;
}

export function PublicTracker({ initialToken }: { initialToken?: string }) {
  const [token, setToken] = useState(initialToken || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicTrackData | null>(null);

  const runLookup = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      setError("Masukkan token pelacakan yang tertera pada nota atau QR.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/public/track?token=${encodeURIComponent(clean)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setData(null);
        setError(json.error || "Pesanan tidak ditemukan.");
      } else {
        setData(json as PublicTrackData);
      }
    } catch {
      setError("Gagal terhubung ke server. Periksa koneksi Anda.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      void runLookup(initialToken);
    }
  }, [initialToken]);

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runLookup(token);
        }}
        className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-5 sm:p-6 space-y-3"
      >
        <label
          htmlFor="tracking-token-input"
          className="block text-sm font-semibold text-[var(--navy)]"
        >
          Token pelacakan dari QR nota
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--teal)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="tracking-token-input"
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Tempel token pelacakan atau pindai QR pada nota"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? "Memeriksa..." : "Lacak pesanan"}
          </button>
        </div>
        <p className="text-xs text-[var(--navy)]">
          Pelacakan publik hanya menampilkan tahap cucian dan estimasi selesai
          tanpa data pribadi.
        </p>
      </form>

      <div aria-live="polite">
        {error ? (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-medium text-[#991B1B]">
            {error}
          </div>
        ) : null}

        {data ? (
          <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--sky)]">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[var(--navy)]">
                  {data.storeName} · Nomor Pesanan
                </p>
                <h2 className="font-heading text-2xl font-bold text-[var(--navy)] tabular-nums mt-0.5">
                  {data.orderNumber}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1.5 rounded-md bg-[var(--navy)] text-white text-xs font-semibold">
                  {data.laundryStatusLabel}
                </span>
                <span className="px-3 py-1.5 rounded-md bg-[var(--sky)] text-[var(--navy)] text-xs font-semibold">
                  {data.paymentStatusLabel}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm bg-[var(--beige)] rounded-lg p-4">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[var(--teal)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[var(--navy)]">
                    Pembaruan terakhir
                  </p>
                  <p className="font-semibold text-[var(--navy)] tabular-nums">
                    {formatDateTimeID(data.updatedAt, data.timezone)}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--teal)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[var(--navy)]">
                    Perkiraan siap di gerai
                    {data.turnaroundName ? ` (${data.turnaroundName})` : ""}
                  </p>
                  <p className="font-semibold text-[var(--navy)] tabular-nums">
                    {formatDateTimeID(
                      data.estimatedReadyAtStoreAt ?? data.estimatedCompletionAt,
                      data.timezone
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--teal)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[var(--navy)]">
                    Jadwal tiba di rumah
                  </p>
                  <p className="font-semibold text-[var(--navy)] tabular-nums">
                    {data.deliveryWindow
                      ? `${data.deliveryWindow.scheduledDate} (${data.deliveryWindow.windowStart}–${data.deliveryWindow.windowEnd})`
                      : data.fulfillmentMode === "PICKUP_DELIVERY"
                        ? "Dijadwalkan saat cucian siap"
                        : "Ambil di gerai"}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-heading font-bold text-base text-[var(--navy)] mb-4">
                Riwayat Tahap Cucian
              </h3>
              <ol className="space-y-4 border-l-2 border-[var(--sky)] pl-5">
                {data.timeline.map((item, idx) => (
                  <li key={`${item.at}-${idx}`} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1 w-3 h-3 rounded-full border-2 border-white ${
                        idx === 0 ? "bg-[var(--teal)]" : "bg-[var(--sky)]"
                      }`}
                    />
                    <p className="text-sm font-medium text-[var(--navy)]">
                      {item.message}
                    </p>
                    <p className="text-xs text-[var(--navy)] tabular-nums mt-0.5">
                      {formatDateTimeID(item.at, data.timezone)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
