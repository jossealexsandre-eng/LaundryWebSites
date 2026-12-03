import { headers } from "next/headers";
import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export interface AuthenticatedActor {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
}

export async function getCurrentActor(
  reqHeaders?: Headers
): Promise<AuthenticatedActor | null> {
  const hdrs = reqHeaders ?? (await headers());
  const session = await auth.api.getSession({
    headers: hdrs,
  });
  if (!session?.user?.id) {
    return null;
  }

  // Always read authoritative role from database to prevent stale session privilege escalation
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      phone: true,
    },
  });

  return dbUser;
}

export async function requireActor(
  reqHeaders?: Headers
): Promise<AuthenticatedActor> {
  const actor = await getCurrentActor(reqHeaders);
  if (!actor) {
    throw new AuthError("Silakan masuk terlebih dahulu.", 401);
  }
  return actor;
}

export async function requireAdminActor(
  reqHeaders?: Headers
): Promise<AuthenticatedActor> {
  const actor = await requireActor(reqHeaders);
  if (actor.role !== "ADMIN") {
    throw new AuthError("Akses khusus admin gerai.", 403);
  }
  return actor;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return; // Non-browser server calls or same-origin navigation without origin header
  const host = request.headers.get("host");
  if (!host) return;
  try {
    const originUrl = new URL(origin);
    if (originUrl.host !== host) {
      throw new AuthError("Permintaan lintas asal ditolak.", 403);
    }
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError("Header asal permintaan tidak valid.", 403);
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof DomainError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        details: error.details,
      },
      { status: error.status }
    );
  }
  if (error instanceof Error) {
    const isClientErr =
      error.message.includes("tidak ditemukan") ||
      error.message.includes("tidak diizinkan") ||
      error.message.includes("harus");
    return NextResponse.json(
      { error: error.message },
      { status: isClientErr ? 400 : 500 }
    );
  }
  return NextResponse.json(
    { error: "Terjadi kesalahan pada server." },
    { status: 500 }
  );
}

export class DomainError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(
    message: string,
    opts?: { status?: number; code?: string; details?: unknown }
  ) {
    super(message);
    this.name = "DomainError";
    this.status = opts?.status ?? 400;
    this.code = opts?.code ?? "DOMAIN_ERROR";
    this.details = opts?.details;
  }
}
