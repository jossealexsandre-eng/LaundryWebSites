"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, CheckCircle2, Plus, Trash2, Upload } from "lucide-react";
import type { TurnaroundPackageDto } from "@/lib/domain/turnaround";
import { DAY_NAMES_ID, formatRupiah } from "@/lib/format";

interface SettingsProps {
  initial: {
    store: {
      storeName: string;
      tagline: string;
      logoUrl: string | null;
      heroImage1Url: string;
      heroImage2Url: string;
      heroImage3Url: string;
      address: string;
      phone: string | null;
      whatsappNumber: string | null;
      email: string | null;
      timezone: string;
      allowCash: boolean;
      allowDigital: boolean;
      allowSelfDropoff: boolean;
      allowPickupDelivery: boolean;
      operatingHours: Array<{
        dayOfWeek: number;
        isOpen: boolean;
        openTime: string;
        closeTime: string;
      }>;
      holidays: Array<{ id: string; holidayDate: string; reason: string }>;
    };
    services: Array<{
      id: string;
      slug: string;
      name: string;
      description: string;
      pricingUnit: "KG" | "ITEM";
      priceAmount: number;
      minimumQty: number;
      estimatedHours: number;
      expressAvailable: boolean;
      expressPriceAmount: number | null;
      expressHours: number | null;
      sortOrder: number;
      isActive: boolean;
      archivedAt: string | null;
    }>;
    zones: Array<{
      id: string;
      name: string;
      kelurahanList: string;
      postalCodes: string;
      pickupFee: number;
      deliveryFee: number;
      isActive: boolean;
      slotTemplates: Array<{
        id: string;
        tripType: "PICKUP" | "DELIVERY";
        startTime: string;
        endTime: string;
        capacity: number;
        isActive: boolean;
      }>;
    }>;
    turnaroundPackages: TurnaroundPackageDto[];
    midtrans: {
      configured: boolean;
      environment: string;
    };
  };
}

export function AdminSettingsClient({ initial }: SettingsProps) {
  const router = useRouter();
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Store identity form
  const [storeName, setStoreName] = useState(initial.store.storeName);
  const [tagline, setTagline] = useState(initial.store.tagline);
  const [logoUrl, setLogoUrl] = useState(initial.store.logoUrl || "");
  const [heroImage1Url, setHeroImage1Url] = useState(
    initial.store.heroImage1Url
  );
  const [heroImage2Url, setHeroImage2Url] = useState(
    initial.store.heroImage2Url
  );
  const [heroImage3Url, setHeroImage3Url] = useState(
    initial.store.heroImage3Url
  );
  const [address, setAddress] = useState(initial.store.address);
  const [phone, setPhone] = useState(initial.store.phone || "");
  const [whatsappNumber, setWhatsappNumber] = useState(
    initial.store.whatsappNumber || ""
  );
  const [email, setEmail] = useState(initial.store.email || "");
  const [timezone, setTimezone] = useState(initial.store.timezone);
  const [allowCash, setAllowCash] = useState(initial.store.allowCash);
  const [allowDigital, setAllowDigital] = useState(initial.store.allowDigital);
  const [allowSelfDropoff, setAllowSelfDropoff] = useState(
    initial.store.allowSelfDropoff
  );
  const [allowPickupDelivery, setAllowPickupDelivery] = useState(
    initial.store.allowPickupDelivery
  );
  const [hours, setHours] = useState(initial.store.operatingHours);

  // Holiday form
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayReason, setHolidayReason] = useState("");

  // Service editor
  const [svcEditId, setSvcEditId] = useState<string | null>(null);
  const [svcName, setSvcName] = useState("");
  const [svcSlug, setSvcSlug] = useState("");
  const [svcDesc, setSvcDesc] = useState("");
  const [svcUnit, setSvcUnit] = useState<"KG" | "ITEM">("KG");
  const [svcPrice, setSvcPrice] = useState("8000");
  const [svcMin, setSvcMin] = useState("3");
  const [svcHours, setSvcHours] = useState("48");
  const [svcExpAvail, setSvcExpAvail] = useState(false);
  const [svcExpPrice, setSvcExpPrice] = useState("");
  const [svcExpHours, setSvcExpHours] = useState("");

  // Zone editor
  const [zoneEditId, setZoneEditId] = useState<string | null>(null);
  const [zoneName, setZoneName] = useState("");
  const [zoneKel, setZoneKel] = useState("");
  const [zonePos, setZonePos] = useState("");
  const [zonePickup, setZonePickup] = useState("4000");
  const [zoneDelivery, setZoneDelivery] = useState("6000");

  // Slot template editor
  const [slotZoneId, setSlotZoneId] = useState(initial.zones[0]?.id || "");
  const [slotTripType, setSlotTripType] = useState<"PICKUP" | "DELIVERY">(
    "PICKUP"
  );
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("11:00");
  const [slotCap, setSlotCap] = useState("3");

  // Turnaround packages editor state
  const [pkgForms, setPkgForms] = useState<
    Record<
      string,
      {
        pricePerKg: string;
        maxWeightKg: string;
        slotQuota: string;
        lastOrderTime: string;
        isRecommended: boolean;
        isActive: boolean;
        eligibleServiceIds: string[];
      }
    >
  >(() =>
    Object.fromEntries(
      initial.turnaroundPackages.map((p) => [
        p.id,
        {
          pricePerKg: String(p.pricePerKg),
          maxWeightKg: p.maxWeightKg != null ? String(p.maxWeightKg) : "",
          slotQuota: String(p.slotQuota),
          lastOrderTime: p.lastOrderTime || "",
          isRecommended: p.isRecommended,
          isActive: p.isActive,
          eligibleServiceIds: p.eligibleServiceIds ?? [],
        },
      ])
    )
  );
  const activeKgServices = initial.services.filter(
    (s) => s.pricingUnit === "KG" && !s.archivedAt
  );

  const callSettings = async (
    key: string,
    action: string,
    data: Record<string, unknown>,
    successMsg: string
  ) => {
    setSaving(key);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, data }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "err",
          text: json.error || "Gagal menyimpan perubahan pengaturan.",
        });
        return false;
      }
      setNotice({ type: "ok", text: successMsg });
      router.refresh();
      return true;
    } catch {
      setNotice({ type: "err", text: "Gagal terhubung ke server." });
      return false;
    } finally {
      setSaving(null);
    }
  };

  const handleImageUpload = async (
    file: File,
    onDone: (publicUrl: string) => void
  ) => {
    setSaving("UPLOAD");
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/uploads", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error || "Unggah gambar gagal." });
        return;
      }
      onDone(json.publicUrl as string);
      setNotice({
        type: "ok",
        text: "Gambar tervalidasi dan tersimpan. Tekan 'Simpan identitas toko' untuk menerapkan.",
      });
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-8">
      <div aria-live="polite">
        {notice ? (
          <div
            className={`rounded-xl p-4 text-sm font-medium flex items-center gap-2 ${
              notice.type === "ok"
                ? "bg-[var(--sky)]/60 border border-[var(--teal)] text-[var(--navy)]"
                : "bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        ) : null}
      </div>

      {/* 1. IDENTITAS TOKO, KONTAK, METODE & JAM OPERASIONAL */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void callSettings(
            "STORE",
            "UPDATE_STORE",
            {
              storeName,
              tagline,
              logoUrl: logoUrl || null,
              heroImage1Url: heroImage1Url || null,
              heroImage2Url: heroImage2Url || null,
              heroImage3Url: heroImage3Url || null,
              address,
              phone: phone || null,
              whatsappNumber: whatsappNumber || null,
              email: email || null,
              timezone,
              allowCash,
              allowDigital,
              allowSelfDropoff,
              allowPickupDelivery,
              operatingHours: hours,
            },
            "Identitas usaha, jam operasional, dan metode layanan berhasil disimpan dan langsung aktif di situs publik."
          );
        }}
        className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--sky)]">
          <div>
            <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
              Identitas Usaha, Kontak & Jam Operasional
            </h2>
            <p className="text-xs text-[var(--navy)] mt-0.5">
              Perubahan langsung memperbarui halaman beranda, footer, dan nota
              cetak.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-md bg-[var(--beige)] text-[var(--navy)]">
            Midtrans: {initial.midtrans.environment} (
            {initial.midtrans.configured ? "Aktif" : "Belum dikonfigurasi"})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="st-name"
              className="block text-xs font-semibold mb-1"
            >
              Nama usaha laundry
            </label>
            <input
              id="st-name"
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="st-tag"
              className="block text-xs font-semibold mb-1"
            >
              Judul hero utama
            </label>
            <input
              id="st-tag"
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="st-addr"
              className="block text-xs font-semibold mb-1"
            >
              Alamat gerai
            </label>
            <input
              id="st-addr"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="st-phone"
              className="block text-xs font-semibold mb-1"
            >
              Nomor telepon gerai
            </label>
            <input
              id="st-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Kosongkan jika tidak ditampilkan"
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="st-wa"
              className="block text-xs font-semibold mb-1"
            >
              Nomor WhatsApp (awalan 62...)
            </label>
            <input
              id="st-wa"
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="Contoh: 6281234567890"
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="st-email"
              className="block text-xs font-semibold mb-1"
            >
              Email gerai
            </label>
            <input
              id="st-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="st-tz"
              className="block text-xs font-semibold mb-1"
            >
              Zona waktu toko
            </label>
            <select
              id="st-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm bg-white"
            >
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
              <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
              <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
            </select>
          </div>
        </div>

        {/* Upload Logo & Foto Utama */}
        <div className="rounded-lg bg-[var(--beige)]/65 p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
            Logo & Foto Hero (JPG/PNG/WebP maks. 3 MB)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center justify-between gap-2 p-3 rounded-lg bg-white border border-[var(--navy)]/15 cursor-pointer">
              <span className="font-semibold">
                Logo ({logoUrl ? "Terpasang" : "Bawaan teks"})
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--teal)] font-semibold">
                <Upload className="w-3.5 h-3.5" /> Unggah
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageUpload(f, setLogoUrl);
                }}
              />
            </label>
            <label className="flex items-center justify-between gap-2 p-3 rounded-lg bg-white border border-[var(--navy)]/15 cursor-pointer">
              <span className="font-semibold">Foto Hero 1 (Kiri)</span>
              <span className="inline-flex items-center gap-1 text-[var(--teal)] font-semibold">
                <Upload className="w-3.5 h-3.5" /> Ganti
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageUpload(f, setHeroImage1Url);
                }}
              />
            </label>
            <label className="flex items-center justify-between gap-2 p-3 rounded-lg bg-white border border-[var(--navy)]/15 cursor-pointer">
              <span className="font-semibold">Foto Hero 2 (Tengah)</span>
              <span className="inline-flex items-center gap-1 text-[var(--teal)] font-semibold">
                <Upload className="w-3.5 h-3.5" /> Ganti
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageUpload(f, setHeroImage2Url);
                }}
              />
            </label>
            <label className="flex items-center justify-between gap-2 p-3 rounded-lg bg-white border border-[var(--navy)]/15 cursor-pointer">
              <span className="font-semibold">Foto Hero 3 (Kanan)</span>
              <span className="inline-flex items-center gap-1 text-[var(--teal)] font-semibold">
                <Upload className="w-3.5 h-3.5" /> Ganti
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageUpload(f, setHeroImage3Url);
                }}
              />
            </label>
          </div>
        </div>

        {/* Metode bayar & layanan */}
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowCash}
              onChange={(e) => setAllowCash(e.target.checked)}
            />
            <span>Aktifkan Tunai</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowDigital}
              onChange={(e) => setAllowDigital(e.target.checked)}
            />
            <span>Aktifkan Digital (Midtrans)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowPickupDelivery}
              onChange={(e) => setAllowPickupDelivery(e.target.checked)}
            />
            <span>Aktifkan Antar Jemput</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowSelfDropoff}
              onChange={(e) => setAllowSelfDropoff(e.target.checked)}
            />
            <span>Aktifkan Gerai</span>
          </label>
        </div>

        {/* Jam operasional per hari */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
            Jam Operasional Mingguan
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {hours.map((h) => (
              <div
                key={h.dayOfWeek}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--beige)]/55 text-xs"
              >
                <label className="flex items-center gap-2 font-semibold w-24">
                  <input
                    type="checkbox"
                    checked={h.isOpen}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((x) =>
                          x.dayOfWeek === h.dayOfWeek
                            ? { ...x, isOpen: e.target.checked }
                            : x
                        )
                      )
                    }
                  />
                  <span>{DAY_NAMES_ID[h.dayOfWeek]}</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    disabled={!h.isOpen}
                    value={h.openTime}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((x) =>
                          x.dayOfWeek === h.dayOfWeek
                            ? { ...x, openTime: e.target.value }
                            : x
                        )
                      )
                    }
                    className="px-2 py-1 rounded border border-[var(--navy)]/20 bg-white tabular-nums"
                  />
                  <span>–</span>
                  <input
                    type="time"
                    disabled={!h.isOpen}
                    value={h.closeTime}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((x) =>
                          x.dayOfWeek === h.dayOfWeek
                            ? { ...x, closeTime: e.target.value }
                            : x
                        )
                      )
                    }
                    className="px-2 py-1 rounded border border-[var(--navy)]/20 bg-white tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving !== null}
          className="btn-primary text-sm"
        >
          {saving === "STORE" ? "Menyimpan..." : "Simpan identitas & jam toko"}
        </button>
      </form>

      {/* 2. HARI LIBUR / TUTUP KHUSUS */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-4">
        <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
          Hari Tutup / Libur Khusus
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <input
            type="date"
            value={holidayDate}
            onChange={(e) => setHolidayDate(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm tabular-nums"
          />
          <input
            type="text"
            value={holidayReason}
            onChange={(e) => setHolidayReason(e.target.value)}
            placeholder="Keterangan libur"
            className="flex-1 min-w-[200px] min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 text-sm"
          />
          <button
            type="button"
            disabled={!holidayDate || !holidayReason.trim() || saving !== null}
            onClick={async () => {
              const ok = await callSettings(
                "HOLIDAY",
                "ADD_HOLIDAY",
                { holidayDate, reason: holidayReason },
                "Tanggal libur ditambahkan."
              );
              if (ok) {
                setHolidayDate("");
                setHolidayReason("");
              }
            }}
            className="btn-primary text-sm min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            Tambah libur
          </button>
        </div>

        <div className="divide-y divide-[var(--sky)]/60 text-sm">
          {initial.store.holidays.map((h) => (
            <div
              key={h.id}
              className="py-2.5 flex items-center justify-between gap-2"
            >
              <span>
                <strong className="tabular-nums">{h.holidayDate}</strong>:{" "}
                {h.reason}
              </span>
              <button
                type="button"
                onClick={() =>
                  void callSettings(
                    "DEL_HOL",
                    "DELETE_HOLIDAY",
                    { id: h.id },
                    "Tanggal libur dihapus."
                  )
                }
                aria-label={`Hapus libur ${h.holidayDate}`}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/15 hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 3. KATALOG LAYANAN & TARIF */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-5">
        <div>
          <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
            Katalog Layanan & Tarif
          </h2>
          <p className="text-xs text-[var(--navy)] mt-0.5">
            Perubahan tarif berlaku untuk pesanan baru. Mengarsipkan layanan
            tetap mempertahankan nota lama.
          </p>
        </div>

        <div className="divide-y divide-[var(--sky)]/70 border border-[var(--sky)] rounded-xl">
          {initial.services.map((s) => (
            <div
              key={s.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${
                s.archivedAt ? "opacity-60 bg-[var(--beige)]/40" : ""
              }`}
            >
              <div>
                <p className="font-semibold text-[var(--navy)]">
                  {s.name}{" "}
                  {s.archivedAt ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--beige)]">
                      Diarsipkan
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-[var(--navy)] tabular-nums">
                  {formatRupiah(s.priceAmount)}/
                  {s.pricingUnit === "KG" ? "kg" : "potong"} · Min.{" "}
                  {s.minimumQty} · {s.estimatedHours} jam
                  {s.expressAvailable && s.expressPriceAmount
                    ? ` · Ekspres ${formatRupiah(s.expressPriceAmount)}`
                    : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSvcEditId(s.id);
                    setSvcName(s.name);
                    setSvcSlug(s.slug);
                    setSvcDesc(s.description);
                    setSvcUnit(s.pricingUnit);
                    setSvcPrice(String(s.priceAmount));
                    setSvcMin(String(s.minimumQty));
                    setSvcHours(String(s.estimatedHours));
                    setSvcExpAvail(s.expressAvailable);
                    setSvcExpPrice(
                      s.expressPriceAmount ? String(s.expressPriceAmount) : ""
                    );
                    setSvcExpHours(s.expressHours ? String(s.expressHours) : "");
                  }}
                  className="btn-secondary text-xs min-h-[38px] px-3"
                >
                  Edit
                </button>
                {!s.archivedAt ? (
                  <button
                    type="button"
                    onClick={() =>
                      void callSettings(
                        "ARCHIVE_SVC",
                        "ARCHIVE_SERVICE",
                        { id: s.id },
                        `Layanan "${s.name}" diarsipkan. Nota lama tetap utuh.`
                      )
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--navy)]/20 text-xs font-semibold inline-flex items-center gap-1 hover:bg-[var(--beige)] cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" /> Arsipkan
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await callSettings(
              "UPSERT_SVC",
              "UPSERT_SERVICE",
              {
                id: svcEditId || undefined,
                name: svcName,
                slug:
                  svcSlug ||
                  svcName
                    .toLowerCase()
                    .replaceAll(/[^a-z0-9]+/g, "-")
                    .replaceAll(/^-|-$/g, ""),
                description: svcDesc,
                pricingUnit: svcUnit,
                priceAmount: Math.round(Number(svcPrice)),
                minimumQty: Number(svcMin),
                estimatedHours: Math.round(Number(svcHours)),
                expressAvailable: svcExpAvail,
                expressPriceAmount:
                  svcExpAvail && svcExpPrice
                    ? Math.round(Number(svcExpPrice))
                    : null,
                expressHours:
                  svcExpAvail && svcExpHours
                    ? Math.round(Number(svcExpHours))
                    : null,
                isActive: true,
              },
              "Layanan katalog berhasil disimpan."
            );
            if (ok) {
              setSvcEditId(null);
              setSvcName("");
              setSvcSlug("");
              setSvcDesc("");
            }
          }}
          className="rounded-xl bg-[var(--beige)]/65 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm"
        >
          <p className="sm:col-span-3 font-semibold text-[var(--navy)]">
            {svcEditId ? "Edit Layanan Terpilih" : "Tambah Layanan Baru"}
          </p>
          <input
            type="text"
            required
            placeholder="Nama layanan"
            value={svcName}
            onChange={(e) => setSvcName(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
          />
          <input
            type="text"
            placeholder="Slug (otomatis jika kosong)"
            value={svcSlug}
            onChange={(e) => setSvcSlug(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
          />
          <select
            value={svcUnit}
            onChange={(e) => setSvcUnit(e.target.value as "KG" | "ITEM")}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
          >
            <option value="KG">Kiloan (kg)</option>
            <option value="ITEM">Satuan (potong)</option>
          </select>
          <input
            type="number"
            required
            min="500"
            placeholder="Tarif reguler (Rp)"
            value={svcPrice}
            onChange={(e) => setSvcPrice(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
          />
          <input
            type="number"
            required
            step="0.5"
            min="0.5"
            placeholder="Minimum (kg/ptg)"
            value={svcMin}
            onChange={(e) => setSvcMin(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
          />
          <input
            type="number"
            required
            min="1"
            placeholder="Durasi reguler (jam)"
            value={svcHours}
            onChange={(e) => setSvcHours(e.target.value)}
            className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
          />
          <input
            type="text"
            required
            placeholder="Deskripsi singkat layanan"
            value={svcDesc}
            onChange={(e) => setSvcDesc(e.target.value)}
            className="sm:col-span-3 min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
          />
          <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={svcExpAvail}
                onChange={(e) => setSvcExpAvail(e.target.checked)}
              />
              <span>Tersedia opsi Ekspres</span>
            </label>
            {svcExpAvail ? (
              <>
                <input
                  type="number"
                  placeholder="Tarif ekspres (Rp)"
                  value={svcExpPrice}
                  onChange={(e) => setSvcExpPrice(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-xs tabular-nums"
                />
                <input
                  type="number"
                  placeholder="Durasi ekspres (jam)"
                  value={svcExpHours}
                  onChange={(e) => setSvcExpHours(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-xs tabular-nums"
                />
              </>
            ) : null}
          </div>
          <div className="sm:col-span-3 flex gap-2">
            <button
              type="submit"
              disabled={saving !== null}
              className="btn-primary text-xs min-h-[40px]"
            >
              {svcEditId ? "Simpan perubahan layanan" : "Tambah layanan"}
            </button>
            {svcEditId ? (
              <button
                type="button"
                onClick={() => {
                  setSvcEditId(null);
                  setSvcName("");
                  setSvcSlug("");
                  setSvcDesc("");
                }}
                className="btn-secondary text-xs min-h-[40px]"
              >
                Batal edit
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {/* 4. ZONA ONGKIR & KAPASITAS SLOT */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-5">
        <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
          Zona Ongkir & Slot Kapasitas Kurir
        </h2>

        <div className="space-y-3">
          {initial.zones.map((z) => (
            <div
              key={z.id}
              className="rounded-xl border border-[var(--sky)] p-4 space-y-2.5 text-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[var(--navy)]">{z.name}</p>
                  <p className="text-xs text-[var(--navy)]">
                    Kelurahan: {z.kelurahanList} · Kode pos: {z.postalCodes}
                  </p>
                  <p className="text-xs font-semibold tabular-nums mt-0.5">
                    Jemput {formatRupiah(z.pickupFee)} · Antar{" "}
                    {formatRupiah(z.deliveryFee)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setZoneEditId(z.id);
                    setZoneName(z.name);
                    setZoneKel(z.kelurahanList);
                    setZonePos(z.postalCodes);
                    setZonePickup(String(z.pickupFee));
                    setZoneDelivery(String(z.deliveryFee));
                  }}
                  className="btn-secondary text-xs min-h-[38px] px-3 shrink-0"
                >
                  Edit zona
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--sky)]/60 text-xs">
                {z.slotTemplates.map((st) => (
                  <span
                    key={st.id}
                    className="px-2.5 py-1 rounded bg-[var(--beige)] tabular-nums"
                  >
                    {st.tripType === "PICKUP" ? "Jemput" : "Antar"}{" "}
                    {st.startTime}–{st.endTime} (kap {st.capacity})
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await callSettings(
                "UPSERT_ZONE",
                "UPSERT_ZONE",
                {
                  id: zoneEditId || undefined,
                  name: zoneName,
                  kelurahanList: zoneKel,
                  postalCodes: zonePos,
                  pickupFee: Math.round(Number(zonePickup)),
                  deliveryFee: Math.round(Number(zoneDelivery)),
                  isActive: true,
                },
                "Zona cakupan & tarif ongkir berhasil disimpan."
              );
              if (ok) {
                setZoneEditId(null);
                setZoneName("");
                setZoneKel("");
                setZonePos("");
              }
            }}
            className="rounded-xl bg-[var(--beige)]/65 p-5 space-y-3 text-sm"
          >
            <p className="font-semibold text-[var(--navy)]">
              {zoneEditId ? "Edit Zona Terpilih" : "Tambah Zona Baru"}
            </p>
            <input
              type="text"
              required
              placeholder="Nama zona (mis. Kemang & Cipete)"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
            />
            <input
              type="text"
              required
              placeholder="Daftar kelurahan (pisahkan koma)"
              value={zoneKel}
              onChange={(e) => setZoneKel(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
            />
            <input
              type="text"
              required
              placeholder="Daftar kode pos (pisahkan koma)"
              value={zonePos}
              onChange={(e) => setZonePos(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                required
                min="0"
                placeholder="Ongkos jemput (Rp)"
                value={zonePickup}
                onChange={(e) => setZonePickup(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
              />
              <input
                type="number"
                required
                min="0"
                placeholder="Ongkos antar (Rp)"
                value={zoneDelivery}
                onChange={(e) => setZoneDelivery(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving !== null}
                className="btn-primary text-xs min-h-[40px]"
              >
                {zoneEditId ? "Simpan zona" : "Tambah zona"}
              </button>
              {zoneEditId ? (
                <button
                  type="button"
                  onClick={() => {
                    setZoneEditId(null);
                    setZoneName("");
                    setZoneKel("");
                    setZonePos("");
                  }}
                  className="btn-secondary text-xs min-h-[40px]"
                >
                  Batal
                </button>
              ) : null}
            </div>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callSettings(
                "UPSERT_SLOT",
                "UPSERT_SLOT_TEMPLATE",
                {
                  zoneId: slotZoneId,
                  tripType: slotTripType,
                  startTime: slotStart,
                  endTime: slotEnd,
                  capacity: Math.max(1, Math.round(Number(slotCap))),
                  isActive: true,
                },
                "Template slot harian berhasil disimpan."
              );
            }}
            className="rounded-xl bg-[var(--beige)]/65 p-5 space-y-3 text-sm"
          >
            <p className="font-semibold text-[var(--navy)]">
              Tambah Template Slot Harian
            </p>
            <select
              value={slotZoneId}
              onChange={(e) => setSlotZoneId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
            >
              {initial.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={slotTripType}
                onChange={(e) =>
                  setSlotTripType(e.target.value as "PICKUP" | "DELIVERY")
                }
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white"
              >
                <option value="PICKUP">Penjemputan</option>
                <option value="DELIVERY">Pengantaran</option>
              </select>
              <input
                type="number"
                min="1"
                max="100"
                value={slotCap}
                onChange={(e) => setSlotCap(e.target.value)}
                placeholder="Kapasitas"
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="time"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
              />
              <input
                type="time"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={!slotZoneId || saving !== null}
              className="btn-primary text-xs min-h-[40px]"
            >
              Simpan slot
            </button>
          </form>
        </div>
      </section>
      {/* 5. WAKTU PENGERJAAN & KUOTA PAKET KILAT */}
      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-5">
        <div>
          <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
            Waktu Pengerjaan & Pengaturan Paket Kilat
          </h2>
          <p className="text-xs text-[var(--navy)] mt-0.5">
            Atur tarif penuh per kg, layanan kiloan yang memenuhi syarat, batas
            berat, kuota produksi, dan batas jam pemesanan. Perubahan harga
            hanya berlaku untuk pesanan baru.
          </p>
        </div>

        <div className="space-y-4">
          {initial.turnaroundPackages.map((pkg) => {
            const form = pkgForms[pkg.id];
            if (!form) return null;
            return (
              <div
                key={pkg.id}
                className="rounded-xl border border-[var(--sky)] bg-[var(--beige)]/45 p-4 space-y-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-heading font-bold text-base text-[var(--navy)]">
                      {pkg.displayName}{" "}
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--white)] border border-[var(--navy)]/15">
                        {pkg.group === "EXPRESS_HOURLY"
                          ? "PAKET KILAT"
                          : "PAKET HARIAN"}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isRecommended}
                        onChange={(e) =>
                          setPkgForms((prev) => ({
                            ...prev,
                            [pkg.id]: {
                              ...form,
                              isRecommended: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>Rekomendasi</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) =>
                          setPkgForms((prev) => ({
                            ...prev,
                            [pkg.id]: { ...form, isActive: e.target.checked },
                          }))
                        }
                      />
                      <span>Aktif</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">
                      Tarif penuh / kg (Rp)
                    </label>
                    <input
                      type="number"
                      min="1000"
                      step="500"
                      value={form.pricePerKg}
                      onChange={(e) =>
                        setPkgForms((prev) => ({
                          ...prev,
                          [pkg.id]: { ...form, pricePerKg: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Batas berat maks (kg, kosong = bebas)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      placeholder="Tanpa batas"
                      value={form.maxWeightKg}
                      onChange={(e) =>
                        setPkgForms((prev) => ({
                          ...prev,
                          [pkg.id]: { ...form, maxWeightKg: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Kuota produksi / slot
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={form.slotQuota}
                      onChange={(e) =>
                        setPkgForms((prev) => ({
                          ...prev,
                          [pkg.id]: { ...form, slotQuota: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Batas jam pemesanan (HH:mm)
                    </label>
                    <input
                      type="time"
                      value={form.lastOrderTime}
                      onChange={(e) =>
                        setPkgForms((prev) => ({
                          ...prev,
                          [pkg.id]: { ...form, lastOrderTime: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white tabular-nums"
                    />
                  </div>
                </div>

                {/* Layanan kiloan yang memenuhi syarat (kosong = semua layanan KG aktif) */}
                {activeKgServices.length > 0 ? (
                  <div className="text-xs space-y-1.5">
                    <p className="font-semibold text-[var(--navy)]">
                      Layanan kiloan yang memenuhi syarat (kosongkan semua untuk
                      mengizinkan seluruh layanan kiloan):
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {activeKgServices.map((svc) => {
                        const checked = form.eligibleServiceIds.includes(svc.id);
                        return (
                          <label
                            key={svc.id}
                            className="inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...form.eligibleServiceIds, svc.id]
                                  : form.eligibleServiceIds.filter(
                                      (id) => id !== svc.id
                                    );
                                setPkgForms((prev) => ({
                                  ...prev,
                                  [pkg.id]: {
                                    ...form,
                                    eligibleServiceIds: next,
                                  },
                                }));
                              }}
                            />
                            <span>{svc.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={() =>
                    void callSettings(
                      `PKG_${pkg.id}`,
                      "UPSERT_TURNAROUND_PACKAGE",
                      {
                        id: pkg.id,
                        pricePerKg: Math.round(Number(form.pricePerKg)),
                        maxWeightKg: form.maxWeightKg.trim()
                          ? Number(form.maxWeightKg)
                          : null,
                        slotQuota: Math.max(1, Math.round(Number(form.slotQuota))),
                        lastOrderTime: form.lastOrderTime.trim() || null,
                        isRecommended: form.isRecommended,
                        isActive: form.isActive,
                        eligibleServiceIds:
                          form.eligibleServiceIds.length > 0
                            ? form.eligibleServiceIds
                            : null,
                      },
                      `Pengaturan paket "${pkg.displayName}" berhasil disimpan.`
                    )
                  }
                  className="btn-primary text-xs min-h-[38px]"
                >
                  {saving === `PKG_${pkg.id}`
                    ? "Menyimpan..."
                    : `Simpan ${pkg.displayName}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
