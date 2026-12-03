import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, requireAdminActor } from "@/lib/auth-guard";
import {
  generateOwnerReport,
  serializeReportToCsv,
  type ReportFilter,
} from "@/lib/domain/reports";

export async function GET(request: NextRequest) {
  try {
    await requireAdminActor();
    const sp = request.nextUrl.searchParams;
    const modeRaw = sp.get("mode") || "day";
    const mode: ReportFilter["mode"] =
      modeRaw === "month" || modeRaw === "range" ? modeRaw : "day";

    const report = await generateOwnerReport({
      mode,
      date: sp.get("date") || undefined,
      month: sp.get("month") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
    });

    if (sp.get("format") === "csv") {
      const csv = serializeReportToCsv(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="rekap-cleanly-${report.startDateKey}-${report.endDateKey}.csv"`,
        },
      });
    }

    return NextResponse.json(report);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
