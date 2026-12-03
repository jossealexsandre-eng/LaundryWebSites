import crypto from "node:crypto";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    "cleanly-fallback-dev-secret-change-in-production";
  return crypto.createHash("sha256").update(secret).digest();
}

export function generateTrackingToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashTrackingToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function encryptTrackingToken(rawToken: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(rawToken, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptTrackingToken(payload: string): string | null {
  try {
    const parts = payload.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      iv
    );
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function generateOrderNumber(storeDateKey: string): string {
  const compactDate = storeDateKey.replaceAll("-", "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CLN-${compactDate}-${suffix}`;
}

export function generateMerchantReference(
  orderNumber: string,
  attemptNumber: number
): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${orderNumber}-P${attemptNumber}-${rand}`;
}

export function computeMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  serverKey: string;
}): string {
  return crypto
    .createHash("sha512")
    .update(
      `${params.orderId}${params.statusCode}${params.grossAmount}${params.serverKey}`
    )
    .digest("hex");
}

export function computeProviderEventDedupKey(parts: {
  merchantReference: string;
  providerTransactionId?: string | null;
  providerStatus: string;
  statusCode?: string | null;
  grossAmountRaw?: string | null;
  settlementTime?: string | null;
}): string {
  const raw = [
    parts.merchantReference,
    parts.providerTransactionId ?? "",
    parts.providerStatus,
    parts.statusCode ?? "",
    parts.grossAmountRaw ?? "",
    parts.settlementTime ?? "",
  ].join("|");
  return crypto.createHash("sha256").update(raw).digest("hex");
}
