import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { DAY_NAMES_ID } from "@/lib/format";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function KontakPage() {
  const store = await getStoreConfig();
  const waClean = store.whatsappNumber?.replaceAll(/[^0-9]/g, "") || "";
  const waHref = waClean
    ? `https://wa.me/${waClean}?text=${encodeURIComponent(`Halo ${store.storeName}, saya ingin bertanya mengenai layanan laundry.`)}`
    : null;

  const sortedHours = [...store.operatingHours].sort((a, b) => {
    const orderA = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
    const orderB = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
    return orderA - orderB;
  });

  return (
    <div className="bg-[var(--white)] py-12 sm:py-16">
      <div className="max-w-[960px] mx-auto px-5 space-y-10">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Informasi Gerai
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Kontak & Jam Operasional {store.storeName}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl bg-[var(--beige)] p-6 space-y-4">
            <h2 className="font-heading text-xl font-bold text-[var(--navy)]">
              Alamat & Kanal Kontak
            </h2>
            <p className="flex items-start gap-3 text-sm text-[var(--navy)]">
              <MapPin className="w-5 h-5 text-[var(--teal)] shrink-0 mt-0.5" />
              <span>{store.address}</span>
            </p>
            {store.phone ? (
              <p className="flex items-center gap-3 text-sm text-[var(--navy)]">
                <Phone className="w-5 h-5 text-[var(--teal)] shrink-0" />
                <a
                  href={`tel:${store.phone.replaceAll(/[^0-9+]/g, "")}`}
                  className="font-semibold hover:underline tabular-nums"
                >
                  {store.phone}
                </a>
              </p>
            ) : null}
            {store.email ? (
              <p className="flex items-center gap-3 text-sm text-[var(--navy)]">
                <Mail className="w-5 h-5 text-[var(--teal)] shrink-0" />
                <a
                  href={`mailto:${store.email}`}
                  className="font-semibold hover:underline"
                >
                  {store.email}
                </a>
              </p>
            ) : null}
            {waHref ? (
              <div className="pt-2">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary w-full sm:w-auto"
                >
                  <MessageCircle className="w-4 h-4" />
                  Buka percakapan WhatsApp
                </a>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-[var(--sky)] bg-[var(--white)] p-6 space-y-4">
            <h2 className="font-heading text-xl font-bold text-[var(--navy)] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[var(--teal)]" />
              Jam Operasional ({store.timezone})
            </h2>
            <ul className="divide-y divide-[var(--sky)]/60 text-sm">
              {sortedHours.map((h) => (
                <li
                  key={h.id}
                  className="py-2.5 flex items-center justify-between"
                >
                  <span className="font-medium text-[var(--navy)]">
                    {DAY_NAMES_ID[h.dayOfWeek]}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--navy)]">
                    {h.isOpen ? `${h.openTime} s.d. ${h.closeTime}` : "Tutup"}
                  </span>
                </li>
              ))}
            </ul>
            {store.holidays.length > 0 ? (
              <div className="pt-3 border-t border-[var(--sky)]">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)] mb-1.5">
                  Hari libur terjadwal
                </p>
                <ul className="space-y-1 text-xs text-[var(--navy)]">
                  {store.holidays.map((hol) => (
                    <li key={hol.id} className="tabular-nums">
                      <strong>{hol.holidayDate}</strong>: {hol.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
