import { execSync } from "node:child_process";

function resolvePushPostgresUrl() {
  const candidates = [
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
  ];
  return candidates
    .find((v) => typeof v === "string" && /^postgres(ql)?:\/\//i.test(v.trim()))
    ?.trim();
}

function run(cmd, extraEnv = {}) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: { ...process.env, ...extraEnv } });
}

run("npx prisma generate");

const pushUrl = resolvePushPostgresUrl();

if (pushUrl) {
  console.log("Database PostgreSQL terdeteksi. Menjalankan sinkronisasi skema dan seed demo...");
  run("npx prisma db push --skip-generate", { DATABASE_URL: pushUrl });
  run("npx tsx prisma/seed-demo.ts", { DATABASE_URL: pushUrl });
} else {
  console.warn(
    "PERINGATAN: Variabel PostgreSQL (DATABASE_URL / POSTGRES_URL) belum diatur. Melewati db push dan seed demo saat build."
  );
}

run("npx next build");
