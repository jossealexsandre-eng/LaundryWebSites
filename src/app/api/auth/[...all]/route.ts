import { toNextJsHandler } from "better-auth/next-js";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

const handlers = toNextJsHandler(auth);

export async function GET(request: NextRequest) {
  return handlers.GET(request);
}

export async function POST(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    path.includes("sign-in") ||
    path.includes("sign-up") ||
    path.includes("forget-password") ||
    path.includes("request-password-reset") ||
    path.includes("reset-password")
  ) {
    const ip = getClientIpFromHeaders(request.headers);
    const limit = checkRateLimit({
      key: `auth:${ip}:${path}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan autentikasi. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }
  }
  return handlers.POST(request);
}
