import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="bg-[var(--beige)]/50 py-20 min-h-[60vh] flex items-center">
      <div className="max-w-[560px] mx-auto px-5 text-center space-y-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
          404 · Halaman Tidak Ditemukan
        </p>
        <h1 className="font-heading text-3xl font-bold text-[var(--navy)]">
          Halaman yang Anda cari tidak tersedia
        </h1>
        <p className="text-sm text-[var(--navy)]">
          Periksa kembali alamat tautan atau kembali ke beranda Cleanly untuk
          menjadwalkan penjemputan cucian.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href="/" className="btn-primary">
            Kembali ke beranda
          </Link>
          <Link href="/pesan" className="btn-secondary">
            Jadwalkan penjemputan
          </Link>
        </div>
      </div>
    </div>
  );
}
