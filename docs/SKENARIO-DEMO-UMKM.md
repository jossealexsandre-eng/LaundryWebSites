# Skenario Demo Penjualan Cleanly untuk Pemilik UMKM Laundry

Gunakan dua jendela (atau ponsel pelanggan + laptop kasir) setelah menjalankan `npm run db:seed:demo` dan `npm run dev`.

## Akun Demo Siap Pakai
- **Pelanggan (layar ponsel / jendela incognito):** `siti@demo.cleanly.id` / `DemoPelanggan123!`
- **Pelanggan ke-2 (uji isolasi privasi):** `budi@demo.cleanly.id` / `DemoPelanggan123!`
- **Admin Kasir (layar desktop):** `admin@demo.cleanly.id` / `DemoAdmin123!`

---

## Alur Demo 5 Menit (Rp34.000 → Rp38.000 + MySQL Workbench)

1. **Layar Ponsel (Pelanggan):**
   - Buka `http://localhost:3000` (tunjukkan beranda Cleanly, cek area `Bangka` / `12730` → muncul ongkos jemput Rp4.000 & antar Rp6.000).
   - Klik **Jadwalkan penjemputan** (`/pesan`), pilih **Cuci Lipat** perkiraan **2,40 kg** (otomatis dihitung minimum 3 kg = Rp24.000 + Rp4.000 + Rp6.000 = **Rp34.000**).
   - Pilih **Tanpa pewangi**, tulis catatan *"Pisahkan kemeja putih"*, pilih alamat tersimpan Siti di Kemang dan slot jemput tersedia, pilih **Bayar di tempat (Tunai)**, lalu masuk sebagai `siti@demo.cleanly.id` dan kirim pesanan.
   - Tunjukkan pesanan muncul di **Pesanan Saya** dengan status **Diajukan** & **Estimasi**.

2. **Layar Desktop (Admin Kasir):**
   - Masuk sebagai `admin@demo.cleanly.id` di `/admin/pesanan`.
   - Tunjukkan angka **Perlu ditangani** bertambah otomatis. Buka pesanan Siti.
   - Klik berurutan: **Konfirmasi penjemputan** → **Catat barang dijemput kurir** → **Catat diterima di gerai**.
   - Pada form **Catat Hasil Timbang**, ubah berat aktual menjadi **3,50 kg** (2 kantong) lalu klik **Simpan hasil timbang & kirim tagihan**.

3. **Kembali ke Layar Ponsel (Pelanggan):**
   - Muat ulang halaman detail pesanan. Tunjukkan perbandingan **Estimasi Rp34.000** vs **Final Rp38.000** beserta penjelasan otomatis kenaikan Rp4.000 dari 0,50 kg di atas minimum 3,00 kg.
   - Tekan **Setujui tagihan Rp38.000**.

4. **Layar Desktop (Admin Kasir → Selesai & Rekap):**
   - Muat ulang layar kerja admin: status berubah menjadi **Tagihan disetujui** & **Tunai belum diterima**.
   - Klik **Mulai proses cuci** → **Tandai siap diantar** (pilih slot antar) → **Berangkatkan pengantaran**.
   - Pada panel **Terima Pembayaran Tunai**, masukkan uang pelanggan `50000` (tampil kembalian `Rp12.000`), centang **Sekaligus catat serah terima**, klik **Terima tunai Rp38.000**.
   - Klik **Cetak nota** (tunjukkan QR pelacakan publik) dan **Cetak label (2 kantong)**.
   - Buka **Rekap Pemilik** (`/admin/laporan`) — tunjukkan kenaikan **Kas tunai diterima +Rp38.000** dan tombol **Ekspor CSV**.

5. **Bukti Persistensi di MySQL Workbench:**
   - Muat ulang browser pelanggan & admin (data tetap utuh).
   - Buka MySQL Workbench pada skema `cleanly_dev`, jalankan `SELECT * FROM orders ORDER BY createdAt DESC LIMIT 5;` dan `SELECT * FROM cash_receipts ORDER BY receivedAt DESC LIMIT 5;` untuk memperlihatkan transaksi tersimpan nyata di database.

6. **Demo Pembayaran Digital (Bila kunci Midtrans Sandbox sudah diisi di `.env`):**
   - Buat pesanan kedua dengan metode **Bayar digital**, timbang dan setujui, klik **Bayar Rp…** menuju Midtrans Sandbox, selesaikan simulasi, lalu tekan **Periksa status** dan tunjukkan nominal masuk ke pos **Digital terverifikasi** pada `/admin/laporan`.
