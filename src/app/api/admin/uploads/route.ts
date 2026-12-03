import { NextRequest, NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertSameOrigin,
  DomainError,
  requireAdminActor,
} from "@/lib/auth-guard";
import { saveValidatedImageUpload } from "@/lib/upload";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireAdminActor();

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new DomainError("Pilih file gambar terlebih dahulu.", {
        status: 400,
      });
    }

    const saved = await saveValidatedImageUpload(file);
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
