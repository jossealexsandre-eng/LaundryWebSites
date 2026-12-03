import Link from "next/link";
import { Download } from "lucide-react";
import {
  generateOwnerReport,
  type ReportFilter,
} from "@/lib/domain/reports";
import {
  LAUNDRY_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/status";
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  getStoreDateKey,
} from "@/lib/format";
import { getStoreConfig } from "@/lib/store-config";
import type { LaundryStatus, PaymentStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string;
    date?: string;
    month?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const sp = await searchParams;
  const store = await getStoreConfig();
  const todayKey = getStoreDateKey(new Date(), store.timezone);

  const mode: ReportFilter["mode"] =
    sp.mode === "month" || sp.mode === "range" ? sp.mode : "day";
  const date = sp.date || todayKey;
  const month = sp.month || todayKey.slice(0, 7);
  const from = sp.from || todayKey;
  const to = sp.to || todayKey;

  const report = await generateOwnerReport({ mode, date, month, from, to });

  const csvParams = new URLSearchParams({
    format: "csv",
    mode,
    date,
    month,
    from,
    to,
  });

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Rekap Keuangan & Produksi · Zona {report.timezone}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
            Rekap Pemilik ({report.startDateKey}
            {report.startDateKey !== report.endDateKey
              ? ` s/d ${report.endDateKey}`
              : ""}
            )
          </h1>
        </div>
        <a
          href={`/api/admin/reports?${csvParams.toString()}`}
          className="btn-primary text-sm"
        >
          <Download className="w-4 h-4" />
          Ekspor CSV
        </a>
      </div>

      {/* Filter periode hari / bulan */}
      <form
        method="GET"
        action="/admin/laporan"
        className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-4 flex flex-wrap gap-3 items-end"
      >
        <div>
          <label
            htmlFor="rep-mode"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Periode
          </label>
          <select
            id="rep-mode"
            name="mode"
            defaultValue={mode}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="day">Harian</option>
            <option value="month">Bulanan</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="rep-date"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Tanggal (Harian)
          </label>
          <input
            id="rep-date"
            name="date"
            type="date"
            defaultValue={date}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
        </div>

        <div>
          <label
            htmlFor="rep-month"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Bulan (Bulanan)
          </label>
          <input
            id="rep-month"
            name="month"
            type="month"
            defaultValue={month}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
        </div>

        <button type="submit" className="btn-secondary text-sm min-h-[42px]">
          Tampilkan rekap
        </button>
      </form>

      {/* Kartu ringkasan kas & operasional */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-4">
          <p className="text-xs font-semibold text-[var(--navy)]">
            Pesanan masuk
          </p>
          <p className="font-heading text-2xl font-bold tabular-nums mt-1 text-[var(--navy)]">
            {report.summary.ordersCreatedCount}
          </p>
          <p className="text-xs text-[var(--navy)] mt-0.5 tabular-nums">
            {formatWeight(report.summary.totalKgProcessed)} diproses
          </p>
        </div>

        <div className="rounded-xl bg-[var(--sky)]/55 border border-[var(--teal)] p-4">
          <p className="text-xs font-semibold text-[var(--navy)]">
            Kas tunai diterima
          </p>
          <p className="font-heading text-2xl font-bold tabular-nums mt-1 text-[var(--navy)]">
            {formatRupiah(report.summary.cashReceivedTotal)}
          </p>
          <p className="text-xs text-[var(--navy)] mt-0.5">
            Berdasarkan tanggal terima kas
          </p>
        </div>

        <div className="rounded-xl bg-[var(--sky)]/55 border border-[var(--teal)] p-4">
          <p className="text-xs font-semibold text-[var(--navy)]">
            Digital terverifikasi
          </p>
          <p className="font-heading text-2xl font-bold tabular-nums mt-1 text-[var(--navy)]">
            {formatRupiah(report.summary.digitalVerifiedTotal)}
          </p>
          <p className="text-xs text-[var(--navy)] mt-0.5">
            Midtrans terverifikasi
          </p>
        </div>

        <div className="rounded-xl bg-[var(--beige)] border border-[var(--navy)]/15 p-4">
          <p className="text-xs font-semibold text-[var(--navy)]">
            Tagihan belum lunas
          </p>
          <p className="font-heading text-2xl font-bold tabular-nums mt-1 text-[var(--navy)]">
            {formatRupiah(report.summary.unpaidBillsTotal)}
          </p>
          <p className="text-xs text-[var(--navy)] mt-0.5 tabular-nums">
            {report.summary.unpaidBillsCount} pesanan aktif
          </p>
        </div>

        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-4">
          <p className="text-xs font-semibold text-[var(--navy)]">
            Koreksi dana terpisah
          </p>
          <p className="font-heading text-2xl font-bold tabular-nums mt-1 text-[var(--navy)]">
            {formatRupiah(report.summary.correctionsNetTotal)}
          </p>
          <p className="text-xs text-[var(--navy)] mt-0.5 tabular-nums">
            {report.summary.correctionsCount} kejadian koreksi
          </p>
        </div>
      </section>

      {/* Tabel transaksi yang sama persis dengan ekspor CSV */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--sky)] flex items-center justify-between">
          <h2 className="font-heading text-base font-bold text-[var(--navy)]">
            Daftar Transaksi Terfilter ({report.rows.length})
          </h2>
          <span className="text-xs text-[var(--navy)]">
            Data tabel di layar sama dengan isi file CSV
          </span>
        </div>

        {report.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[var(--navy)]">
            Belum ada transaksi atau penerimaan dana pada periode ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--beige)] border-b border-[var(--sky)] text-xs font-semibold uppercase tracking-wider text-[var(--navy)]">
                  <th className="py-3 px-4">Nomor</th>
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4">Tahap</th>
                  <th className="py-3 px-4 text-right">Kg</th>
                  <th className="py-3 px-4 text-right">Tunai Diterima</th>
                  <th className="py-3 px-4 text-right">Digital Lunas</th>
                  <th className="py-3 px-4 text-right">Belum Lunas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sky)]/70">
                {report.rows.map((r) => (
                  <tr key={r.orderId} className="hover:bg-[var(--beige)]/40">
                    <td className="py-3 px-4">
                      <Link
                        href={`/admin/pesanan/${r.orderId}`}
                        className="font-semibold text-[var(--navy)] tabular-nums hover:underline"
                      >
                        {r.orderNumber}
                      </Link>
                      <p className="text-xs text-[var(--navy)] tabular-nums">
                        {formatDateTimeID(r.createdAt, report.timezone)}
                      </p>
                    </td>
                    <td className="py-3 px-4">{r.customerName}</td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-semibold">
                        {LAUNDRY_STATUS_LABELS[r.laundryStatus as LaundryStatus] ||
                          r.laundryStatus}
                      </p>
                      <p>
                        {PAYMENT_STATUS_LABELS[r.paymentStatus as PaymentStatus] ||
                          r.paymentStatus}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {r.totalKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatRupiah(r.cashReceived)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatRupiah(r.digitalVerified)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {formatRupiah(r.unpaidOutstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Koreksi dana terpisah */}
      {report.corrections.length > 0 ? (
        <section className="rounded-xl bg-[var(--white)] border border-[#FECACA] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#FEF2F2] border-b border-[#FECACA]">
            <h2 className="font-heading text-base font-bold text-[#991B1B]">
              Koreksi Dana Terpisah (Refund / Reversal / Selisih)
            </h2>
          </div>
          <div className="divide-y divide-[#FECACA]/60 text-sm">
            {report.corrections.map((c) => (
              <div
                key={c.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-[var(--navy)]">
                    {c.orderNumber} · {c.correctionType}
                  </p>
                  <p className="text-xs text-[var(--navy)]">
                    {c.reason} (dicatat oleh {c.recordedByName} pada{" "}
                    {formatDateTimeID(c.effectiveAt, report.timezone)})
                  </p>
                </div>
                <span className="font-heading font-bold tabular-nums text-[#991B1B]">
                  {formatRupiah(c.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
