"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { signIn } from "@/lib/auth-client";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Masukkan email dan kata sandi Anda.");
      return;
    }

    setLoading(true);
    try {
      const res = await signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (res.error) {
        setError(
          res.error.message === "Invalid email or password"
            ? "Email atau kata sandi tidak cocok."
            : res.error.message || "Gagal masuk. Periksa kembali kredensial Anda."
        );
        return;
      }

      // Check authoritative role via profile endpoint for smart default redirect
      if (nextUrl && nextUrl.startsWith("/")) {
        router.push(nextUrl);
        router.refresh();
        return;
      }

      const profileRes = await fetch("/api/account/profile");
      if (profileRes.ok) {
        const data = await profileRes.json();
        if (data?.user?.role === "ADMIN") {
          router.push("/admin/pesanan");
          router.refresh();
          return;
        }
      }

      router.push("/akun/pesanan");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server autentikasi. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--beige)]/55 py-12 sm:py-16 min-h-[70vh]">
      <div className="max-w-[460px] mx-auto px-5">
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
              Masuk ke Akun
            </h1>
            <p className="text-sm text-[var(--navy)] mt-1.5">
              Pantau pesanan, setujui hasil timbang, atau kelola gerai Anda.
            </p>
          </div>

          {nextUrl.startsWith("/pesan") ? (
            <div className="rounded-lg bg-[var(--sky)]/55 border border-[var(--teal)]/35 px-4 py-3 text-sm text-[var(--navy)]">
              Pilihan layanan dan jadwal pesanan Anda tersimpan aman. Masuk
              untuk menyelesaikan pemesanan.
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Alamat email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-[var(--navy)]"
                >
                  Kata sandi
                </label>
                <Link
                  href="/lupa-sandi"
                  className="text-xs font-semibold text-[var(--navy)] underline hover:text-[var(--teal)]"
                >
                  Lupa kata sandi?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
              />
            </div>

            <div aria-live="polite">
              {error ? (
                <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              {loading ? "Memverifikasi akun..." : "Masuk"}
            </button>
          </form>

          <p className="text-sm text-center text-[var(--navy)] pt-2 border-t border-[var(--sky)]/70">
            Belum memiliki akun pelanggan?{" "}
            <Link
              href={
                nextUrl
                  ? `/daftar?next=${encodeURIComponent(nextUrl)}`
                  : "/daftar"
              }
              className="font-semibold underline hover:text-[var(--teal)]"
            >
              Daftar sekarang
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function MasukPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-[var(--navy)]">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
