import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/prisma";
import { sendTransactionalEmail } from "@/lib/email";

const vercelBaseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : null;

const appUrl =
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  vercelBaseUrl ||
  "http://localhost:3000";

export const auth = betterAuth({
  baseURL: appUrl,
  secret:
    process.env.BETTER_AUTH_SECRET ||
    "cleanly-local-dev-secret-key-9f3a8d2c7e1b4056a92f1e8c4b7d3a60",
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 1800, // 30 menit, sekali pakai
    async sendResetPassword({ user, url }) {
      const subject = "Atur ulang kata sandi akun Cleanly Anda";
      const text = [
        `Halo ${user.name},`,
        "",
        "Kami menerima permintaan pengaturan ulang kata sandi untuk akun Cleanly Anda.",
        "Buka tautan berikut (berlaku 30 menit dan hanya dapat dipakai satu kali):",
        url,
        "",
        "Abaikan pesan ini bila Anda tidak merasa meminta pengaturan ulang kata sandi.",
      ].join("\n");

      const html = `
        <div style="font-family: 'DM Sans', Arial, sans-serif; color: #2F4156; max-width: 520px; margin: 0 auto; padding: 24px; background: #F5EFEB;">
          <div style="background: #FFFFFF; padding: 28px; border-radius: 12px; border: 1px solid #C8D9E6;">
            <h2 style="margin: 0 0 12px; color: #2F4156;">Atur Ulang Kata Sandi</h2>
            <p style="line-height: 1.6;">Halo ${user.name}, kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.</p>
            <p style="margin: 24px 0;">
              <a href="${url}" style="display: inline-block; background: #2F4156; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
                Buat Kata Sandi Baru
              </a>
            </p>
            <p style="font-size: 13px; color: #567C8D;">Tautan ini berlaku selama 30 menit dan hanya dapat digunakan satu kali.</p>
          </div>
        </div>
      `;

      await sendTransactionalEmail({
        to: user.email,
        subject,
        text,
        html,
      });
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: false, // Pendaftaran publik selalu menghasilkan CUSTOMER
      },
      phone: {
        type: "string",
        required: false,
        input: true,
      },
      defaultFragrance: {
        type: "string",
        required: false,
        defaultValue: "Tanpa pewangi",
        input: true,
      },
      defaultCareNote: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 hari
    updateAge: 60 * 60 * 24,
  },
  trustedOrigins: (request) => {
    const origins = new Set<string>([
      appUrl,
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
    ]);

    const extra = process.env.TRUSTED_ORIGINS?.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (extra) {
      for (const o of extra) origins.add(o);
    }

    const reqOrigin = request?.headers.get("origin");
    const reqHost =
      request?.headers.get("x-forwarded-host") || request?.headers.get("host");
    if (reqOrigin && reqHost) {
      try {
        const parsed = new URL(reqOrigin);
        // Izinkan same-origin sesuai Host permintaan (mis. localhost:3001 atau IP LAN HP 192.168.x.x:3000)
        // sambil tetap memblokir origin lintas situs (CSRF)
        if (parsed.host === reqHost) {
          origins.add(parsed.origin);
        }
      } catch {
        // Abaikan format origin tidak valid
      }
    }

    return Array.from(origins);
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
