import Link from "next/link";
import { Plus, Search } from "lucide-react";
import type { LaundryStatus, PaymentStatus } from "@prisma/client";
import { AdminQueueAutoRefresh } from "@/components/AdminQueueAutoRefresh";
import {
  LaundryStatusBadge,
  PaymentStatusBadge,
} from "@/components/StatusBadge";
import {
  LAUNDRY_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/status";
import {
  formatDateTimeID,
  formatRupiah,
  getStoreDateKey,
  getStoreDayUtcRange,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    queue?: string;
    status?: string;
    paymentStatus?: string;
    zoneId?: string;
    date?: string;
  }>;
}) {
  const sp = await searchParams;
  const store = await getStoreConfig();
  const todayKey = getStoreDateKey(new Date(), store.timezone);

  const where: Record<string, unknown> = {};
  if (sp.q?.trim()) {
    where.OR = [
      { orderNumber: { contains: sp.q.trim(), mode: "insensitive" } },
      { customerName: { contains: sp.q.trim(), mode: "insensitive" } },
      { customerPhone: { contains: sp.q.trim(), mode: "insensitive" } },
    ];
  }
  if (sp.status) {
    where.laundryStatus = sp.status;
  }
  if (sp.paymentStatus) {
    where.paymentStatus = sp.paymentStatus;
  }
  if (sp.zoneId) {
    where.zoneId = sp.zoneId;
  }
  if (sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date)) {
    const { startUtc, endUtc } = getStoreDayUtcRange(sp.date, store.timezone);
    where.createdAt = { gte: startUtc, lt: endUtc };
  }

  if (sp.queue === "pickup_today") {
    where.laundryStatus = { in: ["SUBMITTED", "PICKUP_CONFIRMED"] };
    where.trips = { some: { tripType: "PICKUP", scheduledDate: todayKey } };
  } else if (sp.queue === "awaiting_weigh") {
    where.laundryStatus = { in: ["RECEIVED_AT_STORE", "REVISION_REQUESTED"] };
  } else if (sp.queue === "awaiting_approval") {
    where.laundryStatus = "AWAITING_APPROVAL";
  } else if (sp.queue === "ready_handover") {
    where.laundryStatus = {
      in: ["READY_FOR_PICKUP", "READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"],
    };
  }

  const [
    orders,
    zones,
    pickupTodayCount,
    awaitingWeighCount,
    awaitingApprovalCount,
    readyHandoverCount,
  ] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        items: true,
        trips: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.serviceZone.findMany({ orderBy: { name: "asc" } }),
    prisma.order.count({
      where: {
        laundryStatus: { in: ["SUBMITTED", "PICKUP_CONFIRMED"] },
        trips: { some: { tripType: "PICKUP", scheduledDate: todayKey } },
      },
    }),
    prisma.order.count({
      where: {
        laundryStatus: { in: ["RECEIVED_AT_STORE", "REVISION_REQUESTED"] },
      },
    }),
    prisma.order.count({ where: { laundryStatus: "AWAITING_APPROVAL" } }),
    prisma.order.count({
      where: {
        laundryStatus: {
          in: ["READY_FOR_PICKUP", "READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"],
        },
      },
    }),
  ]);

  const urgentCards = [
    {
      key: "pickup_today",
      label: "Jemput hari ini",
      count: pickupTodayCount,
      hint: `Jadwal ${todayKey}`,
    },
    {
      key: "awaiting_weigh",
      label: "Menunggu timbang",
      count: awaitingWeighCount,
      hint: "Diterima / revisi",
    },
    {
      key: "awaiting_approval",
      label: "Menunggu persetujuan",
      count: awaitingApprovalCount,
      hint: "Tagihan terkirim",
    },
    {
      key: "ready_handover",
      label: "Siap diserahkan",
      count: readyHandoverCount,
      hint: "Ambil / antar",
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Operasional {store.storeName}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
            Perlu Ditangani & Antrean Pesanan
          </h1>
        </div>
        <div className="flex flex-col sm:items-end gap-2.5">
          <Link href="/admin/kasir" className="btn-primary text-sm">
            <Plus className="w-4 h-4" />
            Catat pelanggan gerai (Kasir)
          </Link>
          <AdminQueueAutoRefresh intervalSeconds={15} />
        </div>
      </div>

      {/* Ringkasan "Perlu ditangani" — setiap angka membuka daftar pesanan yang tepat */}
      <section aria-label="Ringkasan perlu ditangani">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {urgentCards.map((c) => {
            const active = sp.queue === c.key;
            return (
              <Link
                key={c.key}
                href={
                  active
                    ? "/admin/pesanan"
                    : `/admin/pesanan?queue=${encodeURIComponent(c.key)}`
                }
                className={`rounded-xl p-4 sm:p-5 border transition-colors ${
                  active
                    ? "bg-[var(--sky)] border-[var(--teal)]"
                    : "bg-[var(--white)] border-[var(--navy)]/15 hover:bg-[var(--beige)]"
                }`}
              >
                <p className="text-xs font-semibold text-[var(--navy)]">
                  {c.label}
                </p>
                <p className="font-heading text-3xl font-bold text-[var(--navy)] tabular-nums mt-1.5">
                  {c.count}
                </p>
                <p className="text-xs text-[var(--navy)] mt-1">{c.hint}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Filter & pencarian */}
      <form
        method="GET"
        action="/admin/pesanan"
        className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div className="lg:col-span-2">
          <label
            htmlFor="admin-q"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Cari nota / nama / ponsel
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--teal)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="admin-q"
              name="q"
              defaultValue={sp.q || ""}
              placeholder="CLN-... atau nama pelanggan"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[var(--navy)]/25 text-sm"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-status"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Status cucian
          </label>
          <select
            id="admin-status"
            name="status"
            defaultValue={sp.status || ""}
            className="w-full min-h-[42px] px-2.5 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="">Semua tahap</option>
            {(Object.keys(LAUNDRY_STATUS_LABELS) as LaundryStatus[]).map((k) => (
              <option key={k} value={k}>
                {LAUNDRY_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-pay"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Pembayaran
          </label>
          <select
            id="admin-pay"
            name="paymentStatus"
            defaultValue={sp.paymentStatus || ""}
            className="w-full min-h-[42px] px-2.5 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="">Semua status bayar</option>
            {(Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map((k) => (
              <option key={k} value={k}>
                {PAYMENT_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-zone"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Wilayah
          </label>
          <select
            id="admin-zone"
            name="zoneId"
            defaultValue={sp.zoneId || ""}
            className="w-full min-h-[42px] px-2.5 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="">Semua wilayah</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <button type="submit" className="btn-primary text-sm flex-1 min-h-[42px]">
            Terapkan
          </button>
          <Link
            href="/admin/pesanan"
            className="btn-secondary text-sm min-h-[42px] px-3"
          >
            Reset
          </Link>
        </div>
      </form>

      {/* Tabel antrean */}
      {orders.length === 0 ? (
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-8 text-center text-sm text-[var(--navy)]">
          Tidak ada pesanan yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--beige)] border-b border-[var(--sky)] text-xs font-semibold uppercase tracking-wider text-[var(--navy)]">
                  <th className="py-3.5 px-4">Pesanan</th>
                  <th className="py-3.5 px-4">Pelanggan & Layanan</th>
                  <th className="py-3.5 px-4">Status Cucian</th>
                  <th className="py-3.5 px-4">Pembayaran</th>
                  <th className="py-3.5 px-4 text-right">Nominal</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sky)]/70">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-[var(--beige)]/45">
                    <td className="py-3.5 px-4 align-top">
                      <Link
                        href={`/admin/pesanan/${order.id}`}
                        className="font-semibold text-[var(--navy)] tabular-nums hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="text-xs text-[var(--navy)] tabular-nums mt-0.5">
                        {formatDateTimeID(order.createdAt, store.timezone)}
                      </p>
                      <p className="text-xs text-[var(--teal)] mt-0.5">
                        {order.fulfillmentMode === "PICKUP_DELIVERY"
                          ? order.zoneNameSnapshot || "Antar jemput"
                          : "Gerai"}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-semibold text-[var(--navy)]">
                        {order.customerName}
                      </p>
                      <p className="text-xs text-[var(--navy)] tabular-nums">
                        {order.customerPhone}
                      </p>
                      <p className="text-xs text-[var(--navy)] mt-0.5">
                        {order.items
                          .map((i) => i.serviceNameSnapshot)
                          .join(", ")}
                      </p>
                      {order.turnaroundNameSnapshot ? (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[var(--sky)]/60 text-[11px] font-semibold text-[var(--navy)]">
                          {order.turnaroundNameSnapshot}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <LaundryStatusBadge status={order.laundryStatus} />
                    </td>
                    <td className="py-3.5 px-4 align-top space-y-1">
                      <PaymentStatusBadge status={order.paymentStatus} />
                      <p className="text-xs text-[var(--navy)]">
                        {order.paymentMethod === "DIGITAL"
                          ? "Midtrans Digital"
                          : "Tunai"}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right tabular-nums">
                      <p className="font-semibold text-[var(--navy)]">
                        {formatRupiah(order.finalTotal ?? order.estimatedTotal)}
                      </p>
                      <p className="text-xs text-[var(--navy)]">
                        {order.finalTotal != null ? "Final" : "Estimasi"}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right">
                      <Link
                        href={`/admin/pesanan/${order.id}`}
                        className="inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-lg bg-[var(--navy)] text-white text-xs font-semibold hover:bg-[var(--navy-deep)]"
                      >
                        Buka layar kerja
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
