import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth-guard";
import { findAlternativeSlots } from "@/lib/domain/slots";
import { getStoreDateKey } from "@/lib/format";
import {
  getActiveCatalog,
  getStoreConfig,
  matchZoneByQuery,
} from "@/lib/store-config";

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get("q")?.trim() || "";
    const [store, catalog] = await Promise.all([
      getStoreConfig(),
      getActiveCatalog(),
    ]);

    if (!query) {
      return NextResponse.json({
        query: "",
        covered: false,
        zones: catalog.zones,
      });
    }

    const matched = matchZoneByQuery(catalog.zones, query);
    if (!matched) {
      return NextResponse.json({
        query,
        covered: false,
        message:
          "Kelurahan atau kode pos tersebut berada di luar cakupan antar-jemput saat ini. Anda tetap dapat memesan layanan antar & ambil sendiri di gerai.",
        storeAddress: store.address,
        allowSelfDropoff: store.allowSelfDropoff,
      });
    }

    const todayKey = getStoreDateKey(new Date(), store.timezone);
    const nearestSlots = await findAlternativeSlots({
      zoneId: matched.id,
      fromDate: todayKey,
      tripType: "PICKUP",
      maxResults: 4,
    });

    return NextResponse.json({
      query,
      covered: true,
      zone: {
        id: matched.id,
        name: matched.name,
        kelurahanList: matched.kelurahanList,
        postalCodes: matched.postalCodes,
        pickupFee: matched.pickupFee,
        deliveryFee: matched.deliveryFee,
      },
      nearestSlots,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
