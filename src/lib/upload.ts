import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { put } from "@vercel/blob";
import sharp, { type Metadata } from "sharp";
import { DomainError } from "@/lib/auth-guard";

const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB

export function getUploadStorageDir(): string {
  const configured =
    process.env.UPLOAD_STORAGE_DIR ||
    (process.env.VERCEL === "1" ? "/tmp/cleanly-uploads" : "./storage/uploads");
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export async function saveValidatedImageUpload(file: File): Promise<{
  filename: string;
  publicUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  if (!ALLOWED_MIMES.has(file.type)) {
    throw new DomainError(
      "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.",
      { status: 400, code: "INVALID_MIME" }
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new DomainError(
      "Ukuran file gambar harus antara 1 byte hingga 3 MB.",
      { status: 400, code: "INVALID_FILE_SIZE" }
    );
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());

  let metadata: Metadata;
  try {
    metadata = await sharp(rawBuffer).metadata();
  } catch {
    throw new DomainError("Isi file bukan gambar yang valid atau rusak.", {
      status: 400,
      code: "INVALID_IMAGE_CONTENT",
    });
  }

  if (
    !metadata.format ||
    !["jpeg", "png", "webp"].includes(metadata.format) ||
    !metadata.width ||
    !metadata.height
  ) {
    throw new DomainError("Format isi gambar tidak didukung.", {
      status: 400,
      code: "UNSUPPORTED_IMAGE_FORMAT",
    });
  }

  const sanitizedBuffer = await sharp(rawBuffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer({ resolveWithObject: true });

  const filename = `cleanly-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;

  // Di Vercel, simpan permanen ke Vercel Blob bila BLOB_READ_WRITE_TOKEN tersedia
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`uploads/${filename}`, sanitizedBuffer.data, {
      access: "public",
      contentType: "image/webp",
    });
    return {
      filename,
      publicUrl: blob.url,
      width: sanitizedBuffer.info.width,
      height: sanitizedBuffer.info.height,
      sizeBytes: sanitizedBuffer.data.byteLength,
    };
  }

  const targetDir = getUploadStorageDir();
  const fullPath = path.join(targetDir, filename);

  await fs.promises.writeFile(fullPath, sanitizedBuffer.data);
  const stat = await fs.promises.stat(fullPath);
  if (!stat.isFile() || stat.size === 0) {
    throw new DomainError("Gagal menyimpan file gambar ke penyimpanan.", {
      status: 500,
      code: "UPLOAD_PERSIST_FAILED",
    });
  }

  return {
    filename,
    publicUrl: `/api/uploads/${filename}`,
    width: sanitizedBuffer.info.width,
    height: sanitizedBuffer.info.height,
    sizeBytes: stat.size,
  };
}

export function resolveSafeUploadPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(webp|png|jpg|jpeg)$/.test(filename)) {
    return null;
  }
  const dir = getUploadStorageDir();
  const full = path.resolve(dir, filename);
  if (!full.startsWith(dir)) {
    return null;
  }
  return full;
}
