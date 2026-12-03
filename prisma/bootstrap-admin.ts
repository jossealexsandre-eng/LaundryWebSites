import "dotenv/config";
import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  const eq = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1);
  return undefined;
}

async function main() {
  const email = (
    getArg("--email") ||
    process.env.BOOTSTRAP_ADMIN_EMAIL ||
    ""
  )
    .trim()
    .toLowerCase();
  const password =
    getArg("--password") || process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
  const name = (
    getArg("--name") ||
    process.env.BOOTSTRAP_ADMIN_NAME ||
    "Pemilik Cleanly"
  ).trim();

  if (!email || !email.includes("@")) {
    console.error(
      "Harap isi email admin lewat argumen --email=admin@usaha.id atau env BOOTSTRAP_ADMIN_EMAIL."
    );
    process.exit(1);
  }
  if (!password || password.length < 8) {
    console.error(
      "Harap isi kata sandi minimal 8 karakter lewat --password=... atau env BOOTSTRAP_ADMIN_PASSWORD."
    );
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: "ADMIN", name },
    });
    console.log(`Akun admin yang sudah ada diperbarui ke peran ADMIN: ${email}`);
  } else {
    const res = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name,
      },
    });
    if (!res?.user?.id) {
      throw new Error("Gagal membuat akun admin melalui Better Auth.");
    }
    await prisma.user.update({
      where: { id: res.user.id },
      data: { role: "ADMIN", emailVerified: true },
    });
    console.log(`Akun admin awal berhasil dibuat: ${email} (${name})`);
  }

  // Ensure default store settings & operating hours exist
  const setting = await prisma.storeSetting.findUnique({
    where: { id: "default" },
  });
  if (!setting) {
    await prisma.storeSetting.create({
      data: {
        id: "default",
        storeName: "Cleanly",
        tagline: "Titip cucian dari rumah.",
        address: "Jl. Contoh Alamat Gerai No. 1, Jakarta",
        timezone: "Asia/Jakarta",
        isDemoMode: false,
        operatingHours: {
          create: [
            { dayOfWeek: 0, isOpen: true, openTime: "09:00", closeTime: "17:00" },
            { dayOfWeek: 1, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 2, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 3, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 4, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 5, isOpen: true, openTime: "08:00", closeTime: "20:00" },
            { dayOfWeek: 6, isOpen: true, openTime: "08:00", closeTime: "20:00" },
          ],
        },
      },
    });
    console.log("Pengaturan toko bawaan Cleanly berhasil diinisialisasi.");
  }
}

main()
  .catch((err) => {
    console.error("Bootstrap admin gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
