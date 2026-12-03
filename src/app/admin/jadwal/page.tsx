import Link from "next/link";
import { CalendarDays, MapPin, Phone } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import {
  LaundryStatusBadge,
  PaymentStatusBadge,
  TripStatusBadge,
} from "@/components/StatusBadge";
import {
  formatDateKeyID,
  formatRupiah,
  getStoreDateKey,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function AdminSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; zoneId?: string; tripType?: string }>;
}) {
  const sp = await searchParams;
  const store = await getStoreConfig();
  const dateKey =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date)
      ? sp.date
      : getStoreDateKey(new Date(), store.timezone);
  const zoneId = sp.zoneId || "";
  const tripType =
    sp.tripType === "PICKUP" || sp.tripType === "DELIVERY" ? sp.tripType : "";

  const [zones, slots, trips] = await Promise.all([
    prisma.serviceZone.findMany({ orderBy: { name: "asc" } }),
    prisma.scheduleSlot.findMany({
      where: {
        slotDate: dateKey,
        ...(zoneId ? { zoneId } : {}),
        ...(tripType ? { tripType } : {}),
      },
      include: { zone: true },
      orderBy: [{ startTime: "asc" }, { tripType: "asc" }],
    }),
    prisma.orderTrip.findMany({
      where: {
        scheduledDate: dateKey,
        status: { not: "CANCELLED" },
        ...(zoneId ? { order: { zoneId } } : {}),
        ...(tripType ? { tripType } : {}),
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            customerPhone: true,
            laundryStatus: true,
            paymentMethod: true,
            paymentStatus: true,
            finalTotal: true,
            estimatedTotal: true,
            bagCount: true,
            careNotes: true,
          },
        },
        attempts: { orderBy: { attemptNumber: "desc" } },
      },
      orderBy: [{ windowStart: "asc" }, { zoneNameSnapshot: "asc" }],
    }),
  ]);

  // Group trips by slot window + zone for clean manifest printing
  const grouped = new Map<string, typeof trips>();
  for (const t of trips) {
    const key = `${t.windowStart || "??:??"}–${t.windowEnd || "??:??"} · ${t.tripType === "PICKUP" ? "Jemput" : "Antar"} · ${t.zoneNameSnapshot || "Wilayah"}`;
    const arr = grouped.get(key) || [];
    arr.push(t);
    grouped.set(key, arr);
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Agenda Perjalanan Kurir (Khusus Admin)
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
            Agenda Jemput & Antar ({formatDateKeyID(dateKey)})
          </h1>
        </div>
        <PrintButton label="Cetak manifest kurir" />
      </div>

      {/* Filter tanggal, wilayah, arah */}
      <form
        method="GET"
        action="/admin/jadwal"
        className="no-print rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label
            htmlFor="sch-date"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Tanggal agenda
          </label>
          <input
            id="sch-date"
            name="date"
            type="date"
            defaultValue={dateKey}
            className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="sch-zone"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Wilayah
          </label>
          <select
            id="sch-zone"
            name="zoneId"
            defaultValue={zoneId}
            className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="">Semua wilayah</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="sch-type"
            className="block text-xs font-semibold text-[var(--navy)] mb-1"
          >
            Jenis perjalanan
          </label>
          <select
            id="sch-type"
            name="tripType"
            defaultValue={tripType}
            className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
          >
            <option value="">Jemput & Antar</option>
            <option value="PICKUP">Penjemputan saja</option>
            <option value="DELIVERY">Pengantaran saja</option>
          </select>
        </div>
        <button type="submit" className="btn-primary text-sm min-h-[42px]">
          Tampilkan agenda
        </button>
      </form>

      {/* Ringkasan kapasitas slot */}
      {slots.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="font-heading text-base font-bold text-[var(--navy)] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[var(--teal)]" />
            Kapasitas Slot Terpakai ({dateKey})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {slots.map((s) => (
              <div
                key={s.id}
                className="rounded-lg bg-[var(--white)] border border-[var(--sky)] p-3.5 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-[var(--navy)]">
                    {s.zone.name} ·{" "}
                    {s.tripType === "PICKUP" ? "Jemput" : "Antar"}
                  </p>
                  <p className="tabular-nums text-[var(--navy)]">
                    {s.startTime}–{s.endTime}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-[var(--beige)] font-semibold tabular-nums text-[var(--navy)]">
                  {s.reservedCount} / {s.capacity} terpakai
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Daftar tugas per slot dan wilayah */}
      {trips.length === 0 ? (
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-8 text-center text-sm text-[var(--navy)]">
          Tidak ada perjalanan jemput atau antar terjadwal pada {dateKey}.
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(grouped.entries()).map(([groupTitle, groupTrips]) => (
            <section
              key={groupTitle}
              className="print-card rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 overflow-hidden"
            >
              <div className="bg-[var(--sky)]/55 px-5 py-3 border-b border-[var(--sky)] flex items-center justify-between">
                <h3 className="font-heading font-bold text-sm sm:text-base text-[var(--navy)]">
                  {groupTitle}
                </h3>
                <span className="text-xs font-semibold tabular-nums text-[var(--navy)]">
                  {groupTrips.length} titik
                </span>
              </div>
              <div className="divide-y divide-[var(--sky)]/70">
                {groupTrips.map((trip) => (
                  <div
                    key={trip.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-sm"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/pesanan/${trip.order.id}`}
                          className="font-heading font-bold text-base text-[var(--navy)] tabular-nums hover:underline"
                        >
                          {trip.order.orderNumber}
                        </Link>
                        <TripStatusBadge status={trip.status} />
                        <LaundryStatusBadge status={trip.order.laundryStatus} />
                        <PaymentStatusBadge status={trip.order.paymentStatus} />
                      </div>
                      <p className="font-semibold text-[var(--navy)]">
                        {trip.contactNameSnapshot || trip.order.customerName}{" "}
                        <span className="inline-flex items-center gap-1 font-normal tabular-nums ml-2">
                          <Phone className="w-3.5 h-3.5 text-[var(--teal)]" />
                          {trip.contactPhoneSnapshot ||
                            trip.order.customerPhone}
                        </span>
                      </p>
                      <p className="flex items-start gap-1.5 text-xs text-[var(--navy)]">
                        <MapPin className="w-3.5 h-3.5 text-[var(--teal)] shrink-0 mt-0.5" />
                        <span>{trip.addressSnapshot || "-"}</span>
                      </p>
                      <p className="text-xs text-[var(--navy)]">
                        <strong>Petugas:</strong>{" "}
                        {trip.courierName || "Belum ditugaskan"} ·{" "}
                        <strong>Kantong:</strong> {trip.order.bagCount} ·{" "}
                        <strong>Tagihan:</strong>{" "}
                        <span className="tabular-nums font-semibold">
                          {formatRupiah(
                            trip.order.finalTotal ?? trip.order.estimatedTotal
                          )}
                        </span>{" "}
                        ({trip.order.paymentMethod === "CASH" ? "Tunai" : "Digital"})
                      </p>
                      {trip.notes || trip.order.careNotes ? (
                        <p className="text-xs text-[var(--navy)] bg-[var(--beige)] px-2.5 py-1.5 rounded">
                          Catatan: {trip.notes || trip.order.careNotes}
                        </p>
                      ) : null}
                      {trip.attempts.length > 0 ? (
                        <p className="text-xs text-[#991B1B] font-medium">
                          Riwayat percobaan:{" "}
                          {trip.attempts
                            .map((a) => `#${a.attemptNumber} ${a.outcome} (${a.note || "-"})`)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>

                    <div className="no-print shrink-0">
                      <Link
                        href={`/admin/pesanan/${trip.order.id}`}
                        className="btn-secondary text-xs min-h-[40px]"
                      >
                        Catat tindakan kurir
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
