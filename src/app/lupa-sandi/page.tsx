"use client";

import Link from "next/link";
import { useState } from "react";

export default function LupaSandiPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim().includes("@")) {
      setError("Masukkan alamat email yang valid.");
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-sandi`;
      const res = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          redirectTo,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || data.message || "Gagal mengirim permintaan pemulihan.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Gagal terhubung ke server. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--beige)]/55 py-12 sm:py-16 min-h-[70vh]">
      <div className="max-w-[460px] mx-auto px-5">
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="font-heading text-2xl font-bold text-[var(--navy)]">
              Pemulihan Kata Sandi
            </h1>
            <p className="text-sm text-[var(--navy)] mt-1.5">
              Masukkan email akun Anda. Kami akan mengirim tautan sekali pakai
              yang berlaku 30 menit.
            </p>
          </div>

          {submitted ? (
            <div className="rounded-lg bg-[var(--sky)]/55 border border-[var(--teal)]/35 p-4 text-sm text-[var(--navy)] space-y-2">
              <p className="font-semibold">Permintaan pemulihan telah diproses.</p>
              <p>
                Jika email terdaftar, tautan pemulihan telah dikirim ke kotak
                masuk Anda (pada lingkungan pengembangan lokal tanpa SMTP,
                tautan juga dicatat ke folder <code>.tmp/dev-emails/</code>).
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                >
                  Alamat email terdaftar
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                />
              </div>

              {error ? (
                <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full"
              >
                {loading ? "Mengirim tautan..." : "Kirim tautan pemulihan"}
              </button>
            </form>
          )}

          <p className="text-sm text-center text-[var(--navy)]">
            <Link href="/masuk" className="font-semibold underline">
              Kembali ke halaman masuk
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
