import Link from "next/link";
import { Clock, MapPin, Phone } from "lucide-react";
import { SectionWave } from "@/components/SectionWave";
import { DAY_NAMES_ID } from "@/lib/format";

interface FooterStoreProps {
  store: {
    storeName: string;
    address: string;
    phone: string | null;
    whatsappNumber: string | null;
    email: string | null;
    basketImageUrl: string;
    isDemoMode: boolean;
    operatingHours: Array<{
      dayOfWeek: number;
      isOpen: boolean;
      openTime: string;
      closeTime: string;
    }>;
  };
}

function summarizeHours(
  hours: FooterStoreProps["store"]["operatingHours"]
): string[] {
  if (!hours.length) return ["Senin s.d. Minggu: 08.00 s.d. 20.00 WIB"];
  const sorted = [...hours].sort((a, b) => {
    const orderA = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
    const orderB = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
    return orderA - orderB;
  });

  const groups: Array<{ days: string[]; label: string }> = [];
  for (const h of sorted) {
    const label = h.isOpen ? `${h.openTime} s.d. ${h.closeTime}` : "Tutup";
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.days.push(DAY_NAMES_ID[h.dayOfWeek] || "");
    } else {
      groups.push({ days: [DAY_NAMES_ID[h.dayOfWeek] || ""], label });
    }
  }

  return groups.map((g) => {
    const dayRange =
      g.days.length > 1
        ? `${g.days[0]} s.d. ${g.days[g.days.length - 1]}`
        : g.days[0];
    return `${dayRange}: ${g.label}`;
  });
}

export function Footer({ store }: FooterStoreProps) {
  const hourLines = summarizeHours(store.operatingHours);

  return (
    <div className="no-print mt-12">
      {/* Gelombang halus White -> Navy dengan keranjang cucian beristirahat rapi di atas puncak kurva */}
      <div className="relative bg-[var(--white)] pt-16 sm:pt-24">
        <div className="pointer-events-none relative z-10 flex justify-center -mb-14 sm:-mb-20">
          <div className="w-[190px] sm:w-[250px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={store.basketImageUrl}
              alt="Keranjang cucian bersih dengan kain lembut"
              width={457}
              height={379}
              loading="lazy"
              className="w-full h-auto object-contain drop-shadow-[0_14px_22px_rgba(47,65,86,0.22)]"
            />
          </div>
        </div>
        <SectionWave
          topBg="var(--white)"
          bottomFill="var(--navy)"
          variant="footer"
          className="h-12 sm:h-16 lg:h-20"
        />
      </div>

      <footer className="relative bg-[var(--navy)] text-[var(--white)] pt-10 sm:pt-14 pb-12">

        <div className="max-w-[1200px] mx-auto px-5">
          {/* Baris penutup utama sesuai referensi */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center pb-12 border-b border-[var(--white)]/15">
            <div className="md:col-span-5 text-center md:text-left">
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--white)]">
                Siap titip cucian hari ini?
              </h2>
              <p className="mt-2 text-[var(--sky)] text-base">
                Jadwalkan jemput atau datang langsung ke gerai {store.storeName}.
              </p>
            </div>

            <div className="md:col-span-3 flex justify-center">
              <Link
                href="/pesan"
                className="inline-flex items-center justify-center min-h-[46px] px-6 rounded-lg bg-[var(--white)] text-[var(--navy)] font-semibold hover:bg-[var(--beige)] transition-colors"
              >
                Jadwalkan penjemputan
              </Link>
            </div>

            <div className="md:col-span-4 text-center md:text-right">
              {store.phone ? (
                <div>
                  <p className="text-xs uppercase tracking-wider text-[var(--sky)]">
                    Telepon gerai
                  </p>
                  <a
                    href={`tel:${store.phone.replaceAll(/[^0-9+]/g, "")}`}
                    className="inline-flex items-center gap-2 font-heading text-xl font-bold text-[var(--white)] mt-1 hover:underline tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[var(--sky)]" />
                    {store.phone}
                  </a>
                </div>
              ) : null}
            </div>
          </div>

          {/* Informasi operasional, lokasi, dan tautan */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 py-10 text-sm">
            <div className="md:col-span-4 space-y-3">
              <p className="font-heading text-lg font-bold text-[var(--white)]">
                {store.storeName}
              </p>
              <p className="flex items-start gap-2.5 text-[var(--sky)] leading-relaxed">
                <MapPin className="w-4 h-4 shrink-0 mt-1 text-[var(--sky)]" />
                <span>{store.address}</span>
              </p>
              {store.email ? (
                <p className="text-[var(--sky)]">Email: {store.email}</p>
              ) : null}
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="font-heading font-semibold text-[var(--white)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--sky)]" />
                Jam Operasional
              </p>
              <ul className="space-y-1 text-[var(--sky)]">
                {hourLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="font-heading font-semibold text-[var(--white)]">
                  Layanan
                </p>
                <ul className="space-y-2 text-[var(--sky)]">
                  <li>
                    <Link href="/layanan" className="hover:text-white underline-offset-4 hover:underline">
                      Daftar Layanan
                    </Link>
                  </li>
                  <li>
                    <Link href="/harga" className="hover:text-white underline-offset-4 hover:underline">
                      Tarif & Kalkulator
                    </Link>
                  </li>
                  <li>
                    <Link href="/area" className="hover:text-white underline-offset-4 hover:underline">
                      Cek Area Jemput
                    </Link>
                  </li>
                  <li>
                    <Link href="/lacak" className="hover:text-white underline-offset-4 hover:underline">
                      Lacak Pesanan
                    </Link>
                  </li>
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-heading font-semibold text-[var(--white)]">
                  Informasi
                </p>
                <ul className="space-y-2 text-[var(--sky)]">
                  <li>
                    <Link href="/kontak" className="hover:text-white underline-offset-4 hover:underline">
                      Kontak Gerai
                    </Link>
                  </li>
                  <li>
                    <Link href="/privasi" className="hover:text-white underline-offset-4 hover:underline">
                      Kebijakan Privasi
                    </Link>
                  </li>
                  <li>
                    <Link href="/masuk" className="hover:text-white underline-offset-4 hover:underline">
                      Masuk Akun
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-[var(--white)]/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--sky)]">
            <p>
              &copy; {new Date().getFullYear()} {store.storeName}. Seluruh hak
              dilindungi.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
