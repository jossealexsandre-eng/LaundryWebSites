import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  PackageCheck,
  Scale,
} from "lucide-react";
import { AreaChecker } from "@/components/AreaChecker";
import { PriceCalculator } from "@/components/PriceCalculator";
import { PricingTable } from "@/components/PricingTable";
import { Reveal } from "@/components/Reveal";
import { SectionWave } from "@/components/SectionWave";
import { ServiceListInteractive } from "@/components/ServiceListInteractive";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [store, catalog] = await Promise.all([
    getStoreConfig(),
    getActiveCatalog(),
  ]);

  return (
    <div>
      {/* 1. HERO FULL SCREEN */}
      <section className="relative bg-[var(--beige)] -mt-[72px] pt-[80px] sm:pt-[92px] min-h-[100svh] flex flex-col justify-between overflow-x-clip">
        <div className="flex-1 flex flex-col justify-center max-w-[1200px] w-full mx-auto px-5 py-6 sm:py-10">
          <div className="max-w-[860px] w-full mx-auto grid grid-cols-3 gap-4 sm:gap-10 items-center">
            <div className="hero-machine-1 aspect-square flex items-center justify-center transition-transform duration-500 ease-out hover:-translate-y-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={store.heroImage1Url}
                alt="Pintu mesin cuci terbuka dengan kain linen bersih"
                width={800}
                height={800}
                fetchPriority="high"
                loading="eager"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="hero-machine-2 aspect-square flex items-center justify-center transition-transform duration-500 ease-out hover:-translate-y-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={store.heroImage2Url}
                alt="Tekstur kain katun dan handuk lembut di dalam drum mesin"
                width={800}
                height={800}
                fetchPriority="high"
                loading="eager"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="hero-machine-3 aspect-square flex items-center justify-center transition-transform duration-500 ease-out hover:-translate-y-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={store.heroImage3Url}
                alt="Pintu mesin cuci tertutup saat cucian berputar lembut"
                width={800}
                height={800}
                fetchPriority="high"
                loading="eager"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="max-w-[600px] mx-auto text-center mt-8 sm:mt-10">
            <h1 className="hero-copy-1 font-heading text-3xl sm:text-5xl lg:text-[54px] font-bold text-[var(--navy)] leading-[1.1]">
              {store.tagline}
            </h1>
            <p className="hero-copy-2 mt-4 text-base sm:text-lg text-[var(--navy)]/85 leading-relaxed">
              Jemput dari rumah, timbang transparan, kembali rapi.
            </p>
            <div className="hero-copy-3 mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/pesan" className="btn-primary w-full sm:w-auto px-8">
                Jadwalkan penjemputan
              </Link>
              <Link
                href="/#harga"
                className="nav-link-underline inline-flex items-center justify-center min-h-[44px] px-3 text-[15px] font-semibold text-[var(--navy)]"
              >
                Lihat harga
              </Link>
            </div>
          </div>
        </div>

        <div className="w-full">
          <div className="flex justify-center pb-2">
            <a
              href="#layanan"
              aria-label="Gulir ke daftar layanan"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full text-[var(--teal)] hover:text-[var(--navy)] transition-colors"
            >
              <ChevronDown
                aria-hidden="true"
                className="w-5 h-5 hero-scroll-cue"
              />
            </a>
          </div>
          <SectionWave
            topBg="var(--beige)"
            bottomFill="var(--white)"
            variant="gentle"
            className="h-12 sm:h-20 lg:h-24"
          />
        </div>
      </section>

      {/* 2. HANDUK & LAYANAN */}
      <section
        id="layanan"
        className="bg-[var(--white)] pt-12 sm:pt-20 pb-16 sm:pb-24 scroll-mt-20"
      >
        <div className="max-w-[1200px] mx-auto px-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pb-10 sm:pb-14 border-b border-[var(--navy)]/10">
            <Reveal className="lg:col-span-7 space-y-5">
              <h2 className="font-heading text-3xl sm:text-4xl lg:text-[42px] font-bold text-[var(--navy)] leading-[1.15]">
                Pilih perawatan cucianmu
              </h2>
              <div>
                <Link
                  href="/#area-jemput"
                  className="inline-flex items-center gap-2 min-h-[44px] text-sm sm:text-base font-semibold text-[var(--navy)] nav-link-underline"
                >
                  Cek area jemput
                  <ArrowRight
                    aria-hidden="true"
                    className="w-4 h-4 text-[var(--teal)]"
                  />
                </Link>
              </div>
            </Reveal>

            <Reveal
              variant="scale"
              delay={90}
              className="lg:col-span-5 flex justify-center lg:justify-end"
            >
              <div className="relative w-full max-w-[300px] sm:max-w-[340px] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={store.towelsImageUrl}
                  alt="Tumpukan handuk katun terlipat rapi"
                  width={514}
                  height={420}
                  loading="lazy"
                  className="w-[220px] sm:w-[290px] h-auto object-contain mix-blend-multiply transition-transform duration-500 ease-out hover:-translate-y-1"
                />
              </div>
            </Reveal>
          </div>

          <Reveal delay={90} className="mt-10 sm:mt-12">
            <ServiceListInteractive services={catalog.services} />
          </Reveal>
        </div>
      </section>

      <SectionWave
        topBg="var(--white)"
        bottomFill="var(--sky)"
        variant="sweeping"
        className="h-14 sm:h-20 lg:h-24"
      />

      {/* 3. ANTAR JEMPUT */}
      <section
        id="area-jemput"
        className="bg-[var(--sky)] py-14 sm:py-24 scroll-mt-20"
      >
        <div className="max-w-[1200px] mx-auto px-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <Reveal variant="scale" className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl bg-[var(--white)] shadow-[0_18px_42px_rgba(47,65,86,0.12)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={store.rackImageUrl}
                  alt="Rak gantung pakaian laundry dengan kemeja putih bersih berlabel siap antar"
                  width={1000}
                  height={750}
                  loading="lazy"
                  className="w-full h-auto aspect-[4/3] object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
                />
              </div>
            </Reveal>

            <div className="lg:col-span-6 space-y-7">
              <Reveal>
                <h2 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)] leading-[1.15]">
                  Antar jemput sesuai jadwal
                </h2>
              </Reveal>

              <ol className="space-y-3.5">
                <li>
                  <Reveal delay={60} className="flex items-center gap-4">
                    <span className="w-11 h-11 rounded-xl bg-[var(--white)] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(47,65,86,0.06)]">
                      <CalendarClock
                        aria-hidden="true"
                        className="w-5 h-5 text-[var(--teal)]"
                      />
                    </span>
                    <p className="font-heading font-semibold text-base sm:text-lg text-[var(--navy)]">
                      1. Pilih slot penjemputan
                    </p>
                  </Reveal>
                </li>
                <li>
                  <Reveal delay={130} className="flex items-center gap-4">
                    <span className="w-11 h-11 rounded-xl bg-[var(--white)] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(47,65,86,0.06)]">
                      <Scale
                        aria-hidden="true"
                        className="w-5 h-5 text-[var(--teal)]"
                      />
                    </span>
                    <p className="font-heading font-semibold text-base sm:text-lg text-[var(--navy)]">
                      2. Setujui hasil timbang aktual
                    </p>
                  </Reveal>
                </li>
                <li>
                  <Reveal delay={200} className="flex items-center gap-4">
                    <span className="w-11 h-11 rounded-xl bg-[var(--white)] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(47,65,86,0.06)]">
                      <PackageCheck
                        aria-hidden="true"
                        className="w-5 h-5 text-[var(--teal)]"
                      />
                    </span>
                    <p className="font-heading font-semibold text-base sm:text-lg text-[var(--navy)]">
                      3. Terima cucian & nota resmi
                    </p>
                  </Reveal>
                </li>
              </ol>

              <Reveal delay={240}>
                <AreaChecker compact />
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      <SectionWave
        topBg="var(--sky)"
        bottomFill="var(--beige)"
        variant="calm"
        className="h-14 sm:h-20 lg:h-24"
      />

      {/* 4A. PERAWATAN KAIN */}
      <section className="bg-[var(--beige)] py-14 sm:py-24">
        <div className="max-w-[1200px] mx-auto px-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <Reveal className="lg:col-span-5 space-y-6">
              <h2 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)] leading-[1.15]">
                Tanpa pewangi & catatan khusus
              </h2>
              <p className="text-base text-[var(--navy)]/85 leading-relaxed">
                Tersedia opsi Tanpa pewangi dan catatan khusus yang tercetak
                pada label tiap kantong.
              </p>

              <div className="divide-y divide-[var(--navy)]/12 border-y border-[var(--navy)]/12">
                <details className="group py-4">
                  <summary className="cursor-pointer font-semibold text-sm text-[var(--navy)] list-none flex items-center justify-between gap-4">
                    <span>
                      Bagaimana jika berat aktual berbeda dari perkiraan?
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-[var(--teal)] transition-transform duration-200 group-open:rotate-45 text-lg leading-none shrink-0"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-sm text-[var(--navy)]/85 leading-relaxed">
                    Gerai mengirim rincian berat aktual untuk Anda setujui
                    sebelum dicuci.
                  </p>
                </details>
                <details className="group py-4">
                  <summary className="cursor-pointer font-semibold text-sm text-[var(--navy)] list-none flex items-center justify-between gap-4">
                    <span>Kapan pembayaran dilakukan?</span>
                    <span
                      aria-hidden="true"
                      className="text-[var(--teal)] transition-transform duration-200 group-open:rotate-45 text-lg leading-none shrink-0"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-sm text-[var(--navy)]/85 leading-relaxed">
                    Digital dibayar setelah setuju timbang. Tunai dibayar saat
                    serah terima.
                  </p>
                </details>
              </div>
            </Reveal>

            <Reveal variant="float" delay={110} className="lg:col-span-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={store.careImageUrl}
                alt="Tangan merapikan kemeja katun bersih di samping setrika uap"
                width={1100}
                height={821}
                loading="lazy"
                className="w-full h-auto object-contain rounded-2xl transition-transform duration-500 ease-out hover:-translate-y-1"
              />
            </Reveal>
          </div>
        </div>
      </section>

      <SectionWave
        topBg="var(--beige)"
        bottomFill="var(--white)"
        variant="gentle"
        flip
        className="h-12 sm:h-20 lg:h-24"
      />

      {/* 4B. DAFTAR HARGA & KALKULATOR ESTIMASI */}
      <section
        id="harga"
        className="bg-[var(--white)] pt-12 sm:pt-20 pb-10 scroll-mt-20"
      >
        <div className="max-w-[1200px] mx-auto px-5 space-y-12">
          <Reveal>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
              Daftar harga
            </h2>
          </Reveal>

          <PricingTable services={catalog.services} />

          <PriceCalculator
            services={catalog.services}
            zones={catalog.zones}
            turnaroundPackages={catalog.turnaroundPackages}
          />
        </div>
      </section>
    </div>
  );
}
