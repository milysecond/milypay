import { NextResponse } from "next/server";
import { searchByName } from "@/lib/asic";
import {
  COMPANY_DATA_PRICES,
  attributionFor,
  searchCompanies,
  storeConfigured,
  validateLimit,
  validateQuery,
  type CompanyStatusFilter,
} from "@/lib/company-data";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["all", "registered", "deregistered"]);

/**
 * GET /au-company/search?name=&status=all|registered|deregistered&limit=
 * Name search across current and former company names. Empty or invalid queries
 * return 400 before any payment challenge.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const v = validateQuery(searchParams, ["name", "q"]);
  if (!v.ok) return invalid(v);
  const status = (searchParams.get("status") || "all").toLowerCase();
  if (!STATUSES.has(status)) {
    return invalid({ ok: false, status: 400, body: { error: "status must be all, registered or deregistered.", code: "invalid_status" } });
  }
  const limit = validateLimit(searchParams, 8, 25);
  return withX402(req, { price: COMPANY_DATA_PRICES.search, description: `Company name search: ${v.value}` }, async () => {
    try {
      if (!storeConfigured()) {
        const result = await searchByName(v.value, limit);
        if ("error" in result) return NextResponse.json(result, { status: 400 });
        return NextResponse.json({ ...result, attribution: attributionFor("companies") });
      }
      const matches = await searchCompanies(v.value, limit, status as CompanyStatusFilter);
      return dataResponse({ query: v.value, status, count: matches.length, matches }, ["companies"]);
    } catch (e) {
      return storeError(e);
    }
  });
}
