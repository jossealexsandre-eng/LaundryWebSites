# Cleanly — Website Layanan Laundry untuk UMKM Indonesia

Cleanly adalah aplikasi web layanan laundry siap pakai untuk satu usaha laundry (single-tenant) yang dapat dikonfigurasi ulang oleh pemilik melalui panel admin (identitas usaha, logo, foto, kontak, jam operasional, hari libur, layanan, tarif, zona ongkir, slot kapasitas kurir, dan metode bayar).

Dibangun dengan **Next.js App Router**, **React**, **TypeScript strict**, **Tailwind CSS**, **Prisma ORM**, **MySQL Server**, **Better Auth**, dan integrasi **Midtrans Snap**.

---

## Prasyarat (Windows)

1. **Node.js 20+** (disarankan LTS 22/24) dan `npm`.
2. **MySQL Server 8.x** (bisa dari MySQL Installer, Laragon, atau XAMPP/MariaDB kompatibel InnoDB utf8mb4).
3. **MySQL Workbench** untuk memantau skema, tabel, dan transaksi secara visual.

---

## Panduan Instalasi Bersih di Windows + MySQL Workbench

### 1. Jalankan MySQL Server
Pastikan layanan MySQL berjalan (misalnya `MySQL80` atau `MySQLLaragon` di *Services* Windows / panel Laragon).

### 2. Buat Koneksi di MySQL Workbench
1. Buka **MySQL Workbench** → klik tanda **`+`** di samping *MySQL Connections*.
2. Isi:
   - **Connection Name**: `Cleanly Lokal`
   - **Hostname**: `127.0.0.1`
   - **Port**: `3306`
   - **Username**: `root` (untuk penyiapan awal skema & pengguna aplikasi)
3. Klik **Test Connection** → pastikan muncul *Successfully made the MySQL connection* → klik **OK**.

### 3. Buat Skema `cleanly_dev` dan Pengguna Aplikasi
Buka koneksi `Cleanly Lokal` di MySQL Workbench lalu jalankan SQL berikut (ganti `GANTI_PASSWORD_AMAN` dengan sandi lokal pilihan Anda):

```sql
CREATE DATABASE IF NOT EXISTS cleanly_dev
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Opsional: database terpisah untuk menjalankan tes integrasi otomatis
CREATE DATABASE IF NOT EXISTS cleanly_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'cleanly_app'@'localhost' IDENTIFIED BY 'GANTI_PASSWORD_AMAN';
CREATE USER IF NOT EXISTS 'cleanly_app'@'127.0.0.1' IDENTIFIED BY 'GANTI_PASSWORD_AMAN';

GRANT ALL PRIVILEGES ON cleanly_dev.* TO 'cleanly_app'@'localhost';
GRANT ALL PRIVILEGES ON cleanly_dev.* TO 'cleanly_app'@'127.0.0.1';
GRANT ALL PRIVILEGES ON cleanly_test.* TO 'cleanly_app'@'localhost';
GRANT ALL PRIVILEGES ON cleanly_test.* TO 'cleanly_app'@'127.0.0.1';

-- Akses shadow database untuk perintah `prisma migrate dev` saat pengembangan
GRANT ALL PRIVILEGES ON `prisma_migrate_shadow_db_%`.* TO 'cleanly_app'@'localhost';
GRANT ALL PRIVILEGES ON `prisma_migrate_shadow_db_%`.* TO 'cleanly_app'@'127.0.0.1';

FLUSH PRIVILEGES;
```

> Untuk hosting produksi, gunakan alamat host MySQL yang dapat dijangkau server aplikasi, batasi pengguna aplikasi hanya pada database produksi, dan jalankan `npm run db:migrate:deploy` (yang tidak memerlukan shadow database).

### 4. Konfigurasi `.env`
Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` dan `BETTER_AUTH_SECRET`:

```powershell
Copy-Item .env.example .env
```

Contoh `DATABASE_URL`:
```env
DATABASE_URL="mysql://cleanly_app:GANTI_PASSWORD_AMAN@127.0.0.1:3306/cleanly_dev"
```

### 5. Instal Paket, Migrasi, Admin Awal, dan Seed Demo Opsional
```powershell
npm install
npx prisma migrate deploy
npx prisma generate

# Buat akun admin pemilik (ganti dengan kredensial pemilik sebenarnya)
npm run db:bootstrap-admin -- --email=pemilik@usaha.id --password=SandiKuatPemilik123! --name="Pemilik Usaha"

# OPSIONAL: isi data contoh UMKM (layanan, zona Kemang/Senopati/Tebet, 2 akun pelanggan demo, 1 admin demo)
npm run db:seed:demo

# Jalankan server pengembangan
npm run dev
```

Buka `http://localhost:3000`.

---

## Menelusuri Transaksi di MySQL Workbench

1. Di panel **Schemas** MySQL Workbench, klik ikon **Refresh** lalu buka skema **`cleanly_dev` → Tables**.
2. Jalankan kueri berikut untuk menelusuri satu pesanan dari booking hingga pembayaran setelah memuat ulang halaman web:

```sql
USE cleanly_dev;

-- 1. Pesanan utama (termasuk paket waktu pengerjaan, jam siap di gerai, dan status terpisah)
SELECT id, orderNumber, customerName, turnaroundNameSnapshot, turnaroundPricePerKgSnapshot,
       productionStartedAt, estimatedReadyAtStoreAt, laundryStatus, paymentStatus,
       estimatedTotal, finalTotal, createdAt
FROM orders
ORDER BY createdAt DESC
LIMIT 10;

-- 1b. Daftar paket waktu pengerjaan & kuota slot produksi
SELECT code, displayName, `group`, pricePerKg, isRecommended, maxWeightKg, slotQuota, lastOrderTime
FROM turnaround_packages
ORDER BY sortOrder ASC;

SELECT ps.slotDate, tp.displayName, ps.startTime, ps.endTime, ps.usedCount, ps.quota
FROM production_slots ps
JOIN turnaround_packages tp ON tp.id = ps.packageId
ORDER BY ps.slotDate DESC, ps.startTime ASC
LIMIT 20;

-- 2. Rincian item & snapshot tarif (estimasi vs berat aktual)
SELECT o.orderNumber, oi.serviceNameSnapshot, oi.unitPriceSnapshot,
       oi.estimatedQty, oi.actualQty, oi.estimatedLineTotal, oi.actualLineTotal
FROM order_items oi
JOIN orders o ON o.id = oi.orderId
ORDER BY oi.createdAt DESC;

-- 3. Versi penawaran tagihan & persetujuan pelanggan
SELECT o.orderNumber, q.versionNumber, q.totalAmount, q.differenceAmount,
       q.status, q.approvedByRole, q.differenceExplanation
FROM order_quote_versions q
JOIN orders o ON o.id = q.orderId
ORDER BY q.createdAt DESC;

-- 4. Penerimaan kas tunai & percobaan pembayaran digital Midtrans
SELECT o.orderNumber, c.billAmount, c.cashTendered, c.changeAmount, c.receivedByName, c.receivedAt
FROM cash_receipts c
JOIN orders o ON o.id = c.orderId;

SELECT o.orderNumber, p.merchantReference, p.grossAmount, p.status, p.paymentType, p.paidAt
FROM payment_attempts p
JOIN orders o ON o.id = p.orderId;
```

---

## Menguji Email Pemulihan Kata Sandi (Lokal)

- **Tanpa SMTP (bawaan development):** Biarkan `SMTP_HOST=""` di `.env`. Saat pengguna meminta pemulihan di `/lupa-sandi`, isi email termasuk tautan sekali pakai `/reset-sandi?token=...` otomatis disimpan ke folder `.tmp/dev-emails/`.
- **Dengan penampung email lokal (Mailpit / Mailhog):** Jalankan Mailpit (`mailpit.exe` pada port SMTP `1025` dan UI web `http://localhost:8025`), lalu set `SMTP_HOST="127.0.0.1"` dan `SMTP_PORT="1025"` di `.env`.

---

## Memasang Instans Baru untuk Klien UMKM Lain

1. Siapkan database MySQL baru (mis. `laundry_mawar_prod`) dan akun MySQL khusus klien.
2. Atur `.env` klien dengan `DATABASE_URL`, `BETTER_AUTH_SECRET` acak baru, `NEXT_PUBLIC_APP_URL`, serta kredensial Midtrans milik merchant klien.
3. Jalankan `npx prisma migrate deploy` dan `npm run db:bootstrap-admin` (JANGAN jalankan `db:seed:demo` pada instans klien).
4. Masuk sebagai admin klien ke `/admin/pengaturan` untuk mengisi nama usaha, logo, foto gerai, kontak WhatsApp, jam buka, layanan, tarif, zona ongkir, dan kapasitas slot kurir.

---

## Kontrak Operasi Server Penting

| Endpoint | Metode | Peran | Fungsi |
| --- | --- | --- | --- |
| `/api/public/calculate` | `POST` | Publik | Hitung estimasi biaya memakai rumus server tunggal |
| `/api/public/area-check?q=` | `GET` | Publik | Cek cakupan kelurahan/kode pos, ongkos, dan slot terdekat |
| `/api/public/track?token=` | `GET` | Publik (rate-limited) | Pelacakan QR terbatas via SHA-256 hash token |
| `/api/orders` | `POST` | Pelanggan / Admin | Buat pesanan + snapshot tarif/alamat + reservasi slot atomik |
| `/api/admin/orders/walk-in` | `POST` | Admin | Buat pesanan kasir gerai tanpa wajib akun |
| `/api/admin/orders/[id]/weigh` | `POST` | Admin | Catat berat aktual & terbitkan `OrderQuoteVersion` baru |
| `/api/orders/[id]/quote/respond` | `POST` | Pemilik / Admin gerai | Setujui versi tagihan aktif atau minta koreksi |
| `/api/orders/[id]/payments/checkout` | `POST` | Pemilik / Admin | Mulai/lanjutkan 1 percobaan Midtrans Snap aktif |
| `/api/orders/[id]/payments/sync` | `POST` | Pemilik / Admin (rate-limited) | Sinkronisasi langsung via Midtrans Get Transaction Status API |
| `/api/payments/midtrans/notification` | `POST` | Midtrans Webhook | Verifikasi tanda tangan & status otoritatif secara idempoten |
| `/api/admin/orders/[id]/cash` | `POST` | Admin | Catat penerimaan tunai idempoten + uang kembali |
| `/api/admin/reports?format=csv` | `GET` | Admin | Rekap kas & ekspor CSV yang identik dengan tabel layar |

Lihat panduan lanjutan di:
- [docs/PANDUAN-MIDTRANS-SANDBOX.md](docs/PANDUAN-MIDTRANS-SANDBOX.md)
- [docs/SKENARIO-DEMO-UMKM.md](docs/SKENARIO-DEMO-UMKM.md)
- [public/images/ASSETS_PROVENANCE.md](public/images/ASSETS_PROVENANCE.md)
