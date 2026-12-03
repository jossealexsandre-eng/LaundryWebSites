import { getStoreConfig } from "@/lib/store-config";

export const dynamic = "force-dynamic";

export default async function PrivasiPage() {
  const store = await getStoreConfig();

  return (
    <div className="bg-[var(--white)] py-12 sm:py-16">
      <div className="max-w-[760px] mx-auto px-5 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Kebijakan Privasi
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Perlindungan Data Pelanggan {store.storeName}
          </h1>
        </div>

        <div className="space-y-5 text-base text-[var(--navy)] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-heading text-xl font-bold">
              1. Data yang kami simpan
            </h2>
            <p>
              Kami hanya mengumpulkan informasi yang diperlukan untuk memproses
              pesanan laundry Anda: nama, email, nomor telepon, alamat
              penjemputan/pengantaran, preferensi pewangi, catatan perawatan,
              serta riwayat tagihan dan pembayaran.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-xl font-bold">
              2. Keamanan pelacakan publik & nota
            </h2>
            <p>
              Tautan QR pada nota menggunakan token acak berentropi tinggi yang
              hanya disimpan sebagai hash di basis data. Halaman pelacakan
              publik hanya menampilkan tahap cucian, waktu pembaruan, dan
              estimasi selesai. Alamat, nomor kontak, catatan pribadi, serta
              tautan pembayaran hanya dapat diakses melalui akun pemilik pesanan
              atau petugas gerai berwenang.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-xl font-bold">
              3. Pembayaran digital
            </h2>
            <p>
              Transaksi pembayaran digital diproses langsung di halaman resmi
              Midtrans Snap. Kami tidak pernah menyimpan nomor kartu kredit atau
              PIN dompet digital Anda.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
