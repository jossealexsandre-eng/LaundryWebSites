import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { resolveSafeUploadPath } from "@/lib/upload";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const fullPath = resolveSafeUploadPath(filename);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const buffer = await fs.promises.readFile(fullPath);
  const contentType = filename.endsWith(".png")
    ? "image/png"
    : filename.endsWith(".jpg") || filename.endsWith(".jpeg")
      ? "image/jpeg"
      : "image/webp";

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
