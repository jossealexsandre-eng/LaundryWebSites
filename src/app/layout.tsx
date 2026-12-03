import type { Metadata } from "next";
import { DM_Sans, Poppins } from "next/font/google";
import "./globals.css";
import { FloatingWhatsAppButton } from "@/components/FloatingWhatsAppButton";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentActor } from "@/lib/auth-guard";
import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const store = await getStoreConfig().catch(() => null);
  const name = store?.storeName || "Cleanly";
  return {
    title: `${name} | Layanan Laundry Antar Jemput & Gerai`,
    description:
      store?.tagline ||
      "Titip cucian dari rumah. Jadwalkan penjemputan, pantau hasil timbang transparan, dan bayar tunai atau digital.",
    icons: {
      icon: "/favicon.svg",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [store, actor] = await Promise.all([
    getStoreConfig().catch(() => null),
    getCurrentActor().catch(() => null),
  ]);

  const storeName = store?.storeName || "Cleanly";

  return (
    <html lang="id" className={`${poppins.variable} ${dmSans.variable}`}>
      <body className="min-h-screen flex flex-col bg-[var(--white)] text-[var(--navy)] antialiased">
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-[var(--navy)] focus:text-white focus:px-4 focus:py-2 focus:rounded-md"
        >
          Langsung ke konten utama
        </a>

        <Navbar
          storeName={storeName}
          logoUrl={store?.logoUrl ?? null}
          actor={
            actor
              ? {
                  id: actor.id,
                  name: actor.name,
                  email: actor.email,
                  role: actor.role,
                }
              : null
          }
        />

        <main id="konten-utama" className="flex-1">
          {children}
        </main>

        {store && <Footer store={store} />}

        {store && (
          <FloatingWhatsAppButton
            storeName={storeName}
            whatsappNumber={store.whatsappNumber}
          />
        )}
      </body>
    </html>
  );
}
