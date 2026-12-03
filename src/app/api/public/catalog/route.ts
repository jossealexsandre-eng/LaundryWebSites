import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth-guard";
import { getMidtransConfig } from "@/lib/domain/midtrans";
import { getActiveCatalog, getStoreConfig } from "@/lib/store-config";

export async function GET() {
  try {
    const [store, catalog] = await Promise.all([
      getStoreConfig(),
      getActiveCatalog(),
    ]);
    const midtrans = getMidtransConfig();

    return NextResponse.json({
      store,
      services: catalog.services,
      zones: catalog.zones,
      turnaroundPackages: catalog.turnaroundPackages,
      paymentCapabilities: {
        allowCash: store.allowCash,
        allowDigital: store.allowDigital,
        digitalConfigured: midtrans.configured,
        digitalEnvironment: midtrans.environment,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
