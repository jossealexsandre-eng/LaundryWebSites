# Panduan Integrasi & Pengujian Midtrans Snap (Sandbox & Production)

## 1. Pemisahan Konfigurasi Sandbox dan Production

Cleanly memisahkan variabel lingkungan Sandbox dan Production di `.env` (Server Key **tidak pernah** dikirim ke browser):

```env
MIDTRANS_ENV="sandbox" # ganti ke "production" hanya saat siap live

MIDTRANS_SANDBOX_SERVER_KEY="SB-Mid-server-..."
MIDTRANS_SANDBOX_CLIENT_KEY="SB-Mid-client-..."

MIDTRANS_PRODUCTION_SERVER_KEY=""
MIDTRANS_PRODUCTION_CLIENT_KEY=""
```

Jika `MIDTRANS_SANDBOX_SERVER_KEY` (atau `PRODUCTION` saat mode live) kosong:
- Alur **Bayar di tempat (Tunai)** tetap berfungsi penuh.
- Antarmuka menampilkan pemberitahuan **"Pembayaran digital belum diaktifkan toko"** dan menyediakan opsi mengalihkan pesanan ke tunai.

---

## 2. Pengaturan Dashboard Midtrans (MAP)

Masuk ke Midtrans Dashboard (pilih lingkungan **Sandbox** untuk pengujian):

1. Buka **Settings → Configuration**:
   - **Payment Notification URL (HTTPS):**
     `https://<domain-aplikasi-anda>/api/payments/midtrans/notification`
   - **Finish Redirect URL:**
     `https://<domain-aplikasi-anda>/akun/pesanan` (setiap transaksi juga mengirim `callbacks.finish` spesifik ke `/akun/pesanan/[id]?payment=return`).
2. Pastikan kanal pembayaran yang diinginkan aktif di akun merchant (QRIS, Virtual Account BCA/BNI/BRI/Mandiri/Permata, GoPay/ShopeePay).

---

## 3. Pengujian di Localhost dengan Kredensial Sandbox

1. Isi `MIDTRANS_SANDBOX_SERVER_KEY` dan `MIDTRANS_SANDBOX_CLIENT_KEY` dari akun Sandbox Anda di `.env`, lalu mulai ulang `npm run dev`.
2. Buat pesanan dengan metode **Bayar digital**, timbang, dan setujui tagihan.
3. Klik **Bayar Rp…** — pelanggan diarahkan ke halaman hosted checkout Midtrans Sandbox.
4. Selesaikan pembayaran simulasi menggunakan **Midtrans Payment Simulator** (QRIS / Virtual Account / GoPay Sandbox).
5. Karena `localhost:3000` tidak dapat dijangkau langsung oleh webhook HTTPS Midtrans (kecuali menggunakan tunnel seperti ngrok/Cloudflare Tunnel):
   - Saat kembali ke halaman pesanan (`/akun/pesanan/[id]?payment=return`), tekan tombol **Periksa status**.
   - Backend Cleanly memanggil langsung **Midtrans Get Transaction Status API** (`GET https://api.sandbox.midtrans.com/v2/{merchantReference}/status`) secara otoritatif, memverifikasi nominal, mata uang `IDR`, dan lingkungan, lalu mengubah status menjadi **Lunas digital**.

---

## 4. Perbedaan Pengujian Fixture Lokal vs Sandbox Nyata

- **Pengujian Fixture Lokal (`npm run test:integration`):** Menggunakan mock `statusFetcher` terhadap database MySQL nyata `cleanly_test` untuk menguji kasus ekstrem secara deterministik (notifikasi duplikat, notifikasi pending/expire terlambat setelah sukses, nominal tidak cocok, klik ganda checkout, dan peralihan ke tunai setelah kedaluwarsa) tanpa memerlukan kunci merchant eksternal.
- **Pengujian Sandbox Nyata:** Memerlukan `MIDTRANS_SANDBOX_SERVER_KEY` milik akun merchant Sandbox yang sah agar `POST /snap/v1/transactions` dan `GET /v2/{order_id}/status` terhubung langsung ke server Midtrans Sandbox.
