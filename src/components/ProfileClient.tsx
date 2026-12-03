"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

interface AddressItem {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  streetAddress: string;
  kelurahan: string;
  kecamatan: string;
  postalCode: string;
  notes: string | null;
  isDefault: boolean;
  zone: { id: string; name: string } | null;
}

export function ProfileClient({
  user,
  zones,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    defaultFragrance: string | null;
    defaultCareNote: string | null;
    addresses: AddressItem[];
  };
  zones: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || "");
  const [defaultFragrance, setDefaultFragrance] = useState(
    user.defaultFragrance || "Tanpa pewangi"
  );
  const [defaultCareNote, setDefaultCareNote] = useState(
    user.defaultCareNote || ""
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Add / Edit address form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("Rumah");
  const [recipientName, setRecipientName] = useState(user.name);
  const [addrPhone, setAddrPhone] = useState(user.phone || "");
  const [streetAddress, setStreetAddress] = useState("");
  const [kelurahan, setKelurahan] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [zoneId, setZoneId] = useState(zones[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);

  const resetAddressForm = () => {
    setEditingId(null);
    setLabel("Rumah");
    setRecipientName(user.name);
    setAddrPhone(user.phone || "");
    setStreetAddress("");
    setKelurahan("");
    setKecamatan("");
    setPostalCode("");
    setZoneId(zones[0]?.id || "");
    setNotes("");
    setIsDefault(user.addresses.length === 0);
  };

  const openAddForm = () => {
    if (showForm && editingId === null) {
      setShowForm(false);
      return;
    }
    resetAddressForm();
    setShowForm(true);
  };

  const openEditForm = (addr: AddressItem) => {
    setEditingId(addr.id);
    setLabel(addr.label);
    setRecipientName(addr.recipientName);
    setAddrPhone(addr.phone);
    setStreetAddress(addr.streetAddress);
    setKelurahan(addr.kelurahan);
    setKecamatan(addr.kecamatan);
    setPostalCode(addr.postalCode);
    setZoneId(addr.zone?.id || "");
    setNotes(addr.notes || "");
    setIsDefault(addr.isDefault);
    setShowForm(true);
    setMsg(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setMsg(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          defaultFragrance,
          defaultCareNote,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setMsg(d.error || "Gagal menyimpan profil.");
      } else {
        setMsg("Profil dan preferensi cucian berhasil disimpan.");
        router.refresh();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    setMsg(null);
    try {
      const isEditing = Boolean(editingId);
      const url = isEditing
        ? `/api/account/addresses/${editingId}`
        : "/api/account/addresses";
      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          recipientName,
          phone: addrPhone,
          streetAddress,
          kelurahan,
          kecamatan,
          postalCode,
          zoneId: zoneId || null,
          notes,
          isDefault,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setMsg(
          d.error ||
            (isEditing ? "Gagal mengubah alamat." : "Gagal menambah alamat.")
        );
      } else {
        setShowForm(false);
        resetAddressForm();
        setMsg(
          isEditing
            ? "Perubahan alamat berhasil disimpan."
            : "Alamat baru berhasil disimpan."
        );
        router.refresh();
      }
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await fetch(`/api/account/addresses/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (editingId === id) {
        setShowForm(false);
        resetAddressForm();
      }
      setMsg("Alamat berhasil dihapus.");
      router.refresh();
    }
  };

  return (
    <div className="space-y-8">
      {msg ? (
        <div
          aria-live="polite"
          className="rounded-lg bg-[var(--sky)]/60 border border-[var(--teal)] px-4 py-3 text-sm font-medium text-[var(--navy)]"
        >
          {msg}
        </div>
      ) : null}

      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-4"
      >
        <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
          Data Diri & Preferensi Cucian
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="prof-name"
              className="block text-sm font-semibold text-[var(--navy)] mb-1"
            >
              Nama lengkap
            </label>
            <input
              id="prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25"
            />
          </div>
          <div>
            <label
              htmlFor="prof-phone"
              className="block text-sm font-semibold text-[var(--navy)] mb-1"
            >
              Nomor ponsel
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="prof-frag"
              className="block text-sm font-semibold text-[var(--navy)] mb-1"
            >
              Preferensi pewangi bawaan
            </label>
            <select
              id="prof-frag"
              value={defaultFragrance}
              onChange={(e) => setDefaultFragrance(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-white"
            >
              <option value="Tanpa pewangi">Tanpa pewangi</option>
              <option value="Katun lembut (ringan)">Katun lembut (ringan)</option>
              <option value="Lavender segar (ringan)">
                Lavender segar (ringan)
              </option>
            </select>
          </div>
          <div>
            <label
              htmlFor="prof-note"
              className="block text-sm font-semibold text-[var(--navy)] mb-1"
            >
              Catatan perawatan bawaan
            </label>
            <input
              id="prof-note"
              type="text"
              value={defaultCareNote}
              onChange={(e) => setDefaultCareNote(e.target.value)}
              placeholder="Contoh: Pisahkan kemeja putih"
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="btn-primary text-sm"
        >
          {savingProfile ? "Menyimpan..." : "Simpan profil"}
        </button>
      </form>

      <section className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
            Alamat Tersimpan
          </h2>
          <button
            type="button"
            onClick={openAddForm}
            className="btn-secondary text-sm"
          >
            <Plus className="w-4 h-4" />
            Tambah alamat
          </button>
        </div>

        {showForm ? (
          <form
            onSubmit={handleSaveAddress}
            className="rounded-xl bg-[var(--beige)] border border-[var(--teal)]/35 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5"
          >
            <div className="sm:col-span-2 flex items-center justify-between gap-2">
              <p className="font-heading text-base font-bold text-[var(--navy)]">
                {editingId ? `Ubah alamat "${label}"` : "Tambah alamat baru"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetAddressForm();
                }}
                className="text-xs font-semibold text-[var(--navy)] hover:underline cursor-pointer"
              >
                Batal
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Label (Rumah / Kantor)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <input
              type="text"
              required
              placeholder="Nama penerima"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <input
              type="tel"
              required
              placeholder="Nomor ponsel"
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm tabular-nums"
            />
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            >
              <option value="">Deteksi otomatis dari kelurahan/kode pos</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Alamat lengkap jalan & nomor"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              className="sm:col-span-2 min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <input
              type="text"
              required
              placeholder="Kelurahan"
              value={kelurahan}
              onChange={(e) => setKelurahan(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <input
              type="text"
              required
              placeholder="Kecamatan"
              value={kecamatan}
              onChange={(e) => setKecamatan(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <input
              type="text"
              required
              placeholder="Kode pos"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm tabular-nums"
            />
            <input
              type="text"
              placeholder="Patokan kurir (opsional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-[var(--navy)]/25 bg-white text-sm"
            />
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-[var(--navy)] cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="accent-[var(--navy)]"
              />
              <span>Jadikan alamat utama</span>
            </label>
            <div className="sm:col-span-2 flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={savingAddr}
                className="btn-primary text-sm"
              >
                {savingAddr
                  ? "Menyimpan..."
                  : editingId
                    ? "Simpan perubahan"
                    : "Simpan alamat"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetAddressForm();
                }}
                className="btn-secondary text-sm"
              >
                Batal
              </button>
            </div>
          </form>
        ) : null}

        {user.addresses.length === 0 ? (
          <p className="text-sm text-[var(--navy)]">
            Belum ada alamat tersimpan.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {user.addresses.map((addr) => (
              <div
                key={addr.id}
                className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
                  editingId === addr.id
                    ? "border-[var(--teal)] bg-[var(--sky)]/35"
                    : "border-[var(--sky)] bg-[var(--beige)]/45"
                }`}
              >
                <div className="text-sm space-y-1 min-w-0">
                  <p className="font-semibold text-[var(--navy)]">
                    {addr.label}{" "}
                    {addr.isDefault ? (
                      <span className="text-xs px-2 py-0.5 rounded bg-[var(--sky)]">
                        Utama
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[var(--navy)]">
                    {addr.recipientName} · {addr.phone}
                  </p>
                  <p className="text-xs text-[var(--navy)]">
                    {addr.streetAddress}, {addr.kelurahan}, {addr.kecamatan}{" "}
                    {addr.postalCode}
                  </p>
                  {addr.notes ? (
                    <p className="text-xs text-[var(--navy)]/75">
                      Patokan: {addr.notes}
                    </p>
                  ) : null}
                  {addr.zone ? (
                    <p className="text-xs font-medium text-[var(--teal)]">
                      Zona: {addr.zone.name}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditForm(addr)}
                    aria-label={`Ubah alamat ${addr.label}`}
                    title="Ubah alamat"
                    className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/15 bg-white hover:bg-[var(--sky)]/50 text-[var(--navy)] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(addr.id)}
                    aria-label={`Hapus alamat ${addr.label}`}
                    title="Hapus alamat"
                    className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[var(--navy)]/15 bg-white hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
