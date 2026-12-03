"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { signUp } from "@/lib/auth-client";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Masukkan nama lengkap minimal 2 karakter.");
      return;
    }
    if (!email.trim().includes("@")) {
      setError("Masukkan alamat email yang valid.");
      return;
    }
    if (phone.trim().length < 8) {
      setError("Masukkan nomor ponsel aktif untuk koordinasi penjemputan.");
      return;
    }
    if (password.length < 8) {
      setError("Kata sandi minimal terdiri dari 8 karakter.");
      return;
    }

    setLoading(true);
    try {
      const res = await signUp.email({
        email: email.trim().toLowerCase(),
        password,
        name: name.trim(),
        // @ts-expect-error additionalField phone declared in betterAuth user config
        phone: phone.trim(),
      });

      if (res.error) {
        setError(
          res.error.message?.includes("already exists")
            ? "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain."
            : res.error.message || "Pendaftaran gagal. Coba lagi."
        );
        return;
      }

      if (nextUrl && nextUrl.startsWith("/")) {
        router.push(nextUrl);
      } else {
        router.push("/akun/pesanan");
      }
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server pendaftaran.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--beige)]/55 py-12 sm:py-16 min-h-[70vh]">
      <div className="max-w-[480px] mx-auto px-5">
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
              Daftar Akun Pelanggan
            </h1>
            <p className="text-sm text-[var(--navy)] mt-1.5">
              Simpan alamat, preferensi tanpa pewangi, dan pantau nota cucian
              Anda kapan saja.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Nama lengkap
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama penerima cucian"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
              />
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Alamat email
              </label>
              <input
                id="reg-email"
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
              <label
                htmlFor="reg-phone"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Nomor ponsel / WhatsApp
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
              >
                Kata sandi
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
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
              {loading ? "Mendaftarkan akun..." : "Buat akun pelanggan"}
            </button>
          </form>

          <p className="text-sm text-center text-[var(--navy)] pt-2 border-t border-[var(--sky)]/70">
            Sudah punya akun?{" "}
            <Link
              href={
                nextUrl
                  ? `/masuk?next=${encodeURIComponent(nextUrl)}`
                  : "/masuk"
              }
              className="font-semibold underline hover:text-[var(--teal)]"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function DaftarPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-[var(--navy)]">
          Memuat halaman pendaftaran...
        </div>
      }
    >
      <RegisterFormInner />
    </Suspense>
  );
}
