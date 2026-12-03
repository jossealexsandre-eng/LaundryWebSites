"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/auth-client";

interface NavbarProps {
  storeName: string;
  logoUrl: string | null;
  actor: {
    id: string;
    name: string;
    email: string;
    role: "CUSTOMER" | "ADMIN";
  } | null;
}

const PUBLIC_LINKS = [
  { href: "/layanan", label: "Layanan" },
  { href: "/harga", label: "Harga" },
  { href: "/area", label: "Area Jemput" },
  { href: "/lacak", label: "Lacak Pesanan" },
];

export function Navbar({ storeName, logoUrl, actor }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const firstMenuLinkRef = useRef<HTMLAnchorElement>(null);
  const isHome = pathname === "/";

  // Deteksi scroll untuk mengaktifkan efek frosted blur navbar
  useEffect(() => {
    const updateScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  // Close mobile menu on Escape and return focus to toggle button
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      firstMenuLinkRef.current?.focus();
    }
  }, [menuOpen]);

  const handleCloseMenu = (returnFocus = false) => {
    setMenuOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => toggleBtnRef.current?.focus());
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setMenuOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const headerSurface = scrolled
    ? "bg-[var(--white)]/76 backdrop-blur-xl backdrop-saturate-150 border-b border-[var(--navy)]/10 shadow-[0_8px_28px_rgba(47,65,86,0.08)]"
    : isHome
      ? "bg-transparent border-b border-transparent"
      : "bg-[var(--white)]/92 border-b border-[var(--sky)]/60";

  return (
    <header
      data-scrolled={scrolled ? "true" : "false"}
      className={`no-print sticky top-0 z-50 transition-[background-color,backdrop-filter,border-color,box-shadow] duration-300 ease-out ${headerSurface}`}
    >
      <div className="max-w-[1200px] mx-auto px-5 h-[72px] flex items-center justify-between gap-4">
        {/* Wordmark Cleanly */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[var(--navy)] font-heading font-bold text-xl tracking-tight shrink-0"
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={storeName}
              className="h-8 w-auto max-w-[140px] object-contain"
            />
          ) : null}
          <span>{storeName}</span>
        </Link>

        {/* Navigasi desktop */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-8 text-[15px] font-medium"
        >
          {PUBLIC_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                data-active={active ? "true" : "false"}
                className="nav-link-underline text-[var(--navy)] py-1"
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Aksi akun desktop */}
        <div className="hidden md:flex items-center gap-3">
          {!actor ? (
            <Link
              href="/masuk"
              className="inline-flex items-center justify-center min-h-[44px] px-4 text-[15px] font-semibold text-[var(--navy)] border border-[var(--navy)]/25 rounded-lg hover:bg-[var(--beige)] transition-colors"
            >
              Masuk
            </Link>
          ) : (
            <>
              {actor.role === "ADMIN" ? (
                <Link
                  href="/admin/pesanan"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 text-[15px] font-semibold bg-[var(--navy)] text-white rounded-lg hover:bg-[var(--navy-deep)] transition-colors"
                >
                  Panel Admin
                </Link>
              ) : (
                <Link
                  href="/akun/pesanan"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 text-[15px] font-semibold bg-[var(--sky)]/55 text-[var(--navy)] rounded-lg hover:bg-[var(--sky)] transition-colors"
                >
                  Pesanan Saya
                </Link>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center justify-center min-h-[44px] px-3 text-sm font-medium text-[var(--navy)] hover:underline cursor-pointer"
              >
                {signingOut ? "Keluar..." : "Keluar"}
              </button>
            </>
          )}
        </div>

        {/* Tombol menu ponsel 3 garis -> tanda tutup (180ms) */}
        <button
          ref={toggleBtnRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="menu-ponsel"
          aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          onClick={() => (menuOpen ? handleCloseMenu(true) : setMenuOpen(true))}
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[var(--sky)] text-[var(--navy)] hover:bg-[var(--beige)] cursor-pointer"
        >
          <span className="relative w-5 h-4 flex flex-col justify-between">
            <span
              className={`block h-0.5 w-5 bg-[var(--navy)] rounded-full transition-transform duration-180 origin-center ${
                menuOpen ? "translate-y-[7px] rotate-45" : ""
              }`}
            />
            <span
              className={`block h-0.5 w-5 bg-[var(--navy)] rounded-full transition-opacity duration-180 ${
                menuOpen ? "opacity-0" : "opacity-100"
              }`}
            />
            <span
              className={`block h-0.5 w-5 bg-[var(--navy)] rounded-full transition-transform duration-180 origin-center ${
                menuOpen ? "-translate-y-[7px] -rotate-45" : ""
              }`}
            />
          </span>
        </button>
      </div>

      {/* Panel navigasi ponsel */}
      {menuOpen && (
        <div
          id="menu-ponsel"
          role="dialog"
          aria-label="Menu navigasi ponsel"
          className="md:hidden bg-[var(--white)]/95 backdrop-blur-xl border-t border-[var(--sky)] px-5 py-5 shadow-lg"
        >
          <nav className="flex flex-col gap-1">
            {PUBLIC_LINKS.map((link, idx) => (
              <Link
                key={link.href}
                ref={idx === 0 ? firstMenuLinkRef : undefined}
                href={link.href}
                onClick={() => handleCloseMenu(false)}
                className={`min-h-[44px] flex items-center px-3 rounded-lg text-base font-medium ${
                  pathname === link.href
                    ? "bg-[var(--sky)]/50 text-[var(--navy)] font-semibold"
                    : "text-[var(--navy)] hover:bg-[var(--beige)]"
                }`}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/pesan"
              onClick={() => handleCloseMenu(false)}
              className="btn-primary w-full mt-3"
            >
              Jadwalkan penjemputan
            </Link>

            <div className="my-3 border-t border-[var(--sky)]/70" />

            {!actor ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/masuk"
                  onClick={() => handleCloseMenu(false)}
                  className="btn-secondary w-full"
                >
                  Masuk
                </Link>
                <Link
                  href="/daftar"
                  onClick={() => handleCloseMenu(false)}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-[var(--beige)] text-[var(--navy)] font-semibold"
                >
                  Daftar
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="px-3 text-sm text-[var(--navy)]">
                  Masuk sebagai <strong>{actor.name}</strong>
                </p>
                {actor.role === "ADMIN" ? (
                  <Link
                    href="/admin/pesanan"
                    onClick={() => handleCloseMenu(false)}
                    className="btn-secondary w-full"
                  >
                    Panel Admin
                  </Link>
                ) : (
                  <Link
                    href="/akun/pesanan"
                    onClick={() => handleCloseMenu(false)}
                    className="btn-secondary w-full"
                  >
                    Pesanan Saya
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="min-h-[44px] px-3 text-left text-sm font-medium text-[var(--navy)] hover:bg-[var(--beige)] rounded-lg"
                >
                  {signingOut ? "Sedang keluar..." : "Keluar dari akun"}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleCloseMenu(true)}
              className="mt-2 min-h-[44px] text-sm font-medium text-[var(--navy)] underline text-center"
            >
              Tutup menu
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
