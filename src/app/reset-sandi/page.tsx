"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function ResetFormInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Token pemulihan tidak ditemukan atau sudah tidak berlaku.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword, token }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(
          data.message ||
            data.error ||
            "Tautan pemulihan sudah kedaluwarsa atau pernah digunakan."
        );
        return;
      }
      setDone(true);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--beige)]/55 py-12 sm:py-16 min-h-[70vh]">
      <div className="max-w-[460px] mx-auto px-5">
        <div className="rounded-xl bg-[var(--white)] border border-[var(--navy)]/15 p-6 sm:p-8 space-y-5">
          <h1 className="font-heading text-2xl font-bold text-[var(--navy)]">
            Buat Kata Sandi Baru
          </h1>

          {done ? (
            <div className="space-y-4">
              <p className="rounded-lg bg-[var(--sky)]/55 border border-[var(--teal)]/35 p-4 text-sm text-[var(--navy)] font-medium">
                Kata sandi Anda berhasil diperbarui. Silakan masuk menggunakan
                kata sandi baru.
              </p>
              <Link href="/masuk" className="btn-primary w-full">
                Masuk sekarang
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="new-pass"
                  className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                >
                  Kata sandi baru
                </label>
                <input
                  id="new-pass"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--navy)]/25 bg-[var(--white)] text-[var(--navy)]"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-pass"
                  className="block text-sm font-semibold text-[var(--navy)] mb-1.5"
                >
                  Ulangi kata sandi baru
                </label>
                <input
                  id="confirm-pass"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi"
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
                {loading ? "Menyimpan..." : "Simpan kata sandi baru"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetSandiPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-[var(--navy)]">
          Memuat halaman...
        </div>
      }
    >
      <ResetFormInner />
    </Suspense>
  );
}
