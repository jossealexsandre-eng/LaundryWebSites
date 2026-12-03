import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, DomainError } from "@/lib/auth-guard";
import { getAvailableSlotsForDate } from "@/lib/domain/slots";

export async function GET(request: NextRequest) {
  try {
    const zoneId = request.nextUrl.searchParams.get("zoneId")?.trim();
    const slotDate = request.nextUrl.searchParams.get("date")?.trim();
    const tripTypeRaw = (
      request.nextUrl.searchParams.get("tripType") || "PICKUP"
    ).toUpperCase();
    const includeFull =
      request.nextUrl.searchParams.get("includeFull") === "true";

    if (!zoneId || !slotDate || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      throw new DomainError("Parameter zoneId dan date (YYYY-MM-DD) wajib diisi.", {
        status: 400,
      });
    }
    if (tripTypeRaw !== "PICKUP" && tripTypeRaw !== "DELIVERY") {
      throw new DomainError("tripType harus PICKUP atau DELIVERY.", {
        status: 400,
      });
    }

    const result = await getAvailableSlotsForDate({
      zoneId,
      slotDate,
      tripType: tripTypeRaw,
      includeFull,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
