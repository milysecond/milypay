import { NextResponse } from "next/server";
import { isOpsAuthorized } from "@/lib/ops-auth";
import { monthSummaryCsv, monthlyGstSummary, monthWindow } from "@/lib/gst-ledger";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json(
    { error: "Unauthorized", code: "unauthorized", brand: "Milypay" },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="milypay-ops"' } },
  );
}

/** Monthly GST batch for settled x402 calls. Ops token required. */
export async function GET(req: Request) {
  if (!process.env.OPS_TOKEN) {
    return NextResponse.json(
      { error: "OPS_TOKEN not configured", code: "not_configured", brand: "Milypay" },
      { status: 503 },
    );
  }
  if (!isOpsAuthorized(req)) return unauthorized();

  const url = new URL(req.url);
  const month = url.searchParams.get("month") || "";
  if (!monthWindow(month)) {
    return NextResponse.json(
      { error: "month must be YYYY-MM", code: "bad_request", brand: "Milypay" },
      { status: 400 },
    );
  }

  try {
    const summary = await monthlyGstSummary(month);
    if ((url.searchParams.get("format") || "json").toLowerCase() === "csv") {
      return new NextResponse(monthSummaryCsv(summary), {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="gst-ledger-${month}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    const body =
      url.searchParams.get("detail") === "1"
        ? summary
        : { ...summary, lines: undefined };
    return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const message = e instanceof Error ? e.message : "ledger read failed";
    const status = message.includes("TURSO") || message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message, code: "ledger_unavailable", brand: "Milypay" }, { status });
  }
}
