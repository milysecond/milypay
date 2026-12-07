import {
  searchBusinessNames,
  validateLimit,
  validateQuery,
  type BnStatusFilter,
} from "@/lib/company-data";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["all", "registered", "cancelled"]);

/** GET /au-company/business-names/search?q=&status=all|registered|cancelled&limit= */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const v = validateQuery(searchParams, ["q", "name"]);
  if (!v.ok) return invalid(v);
  const status = (searchParams.get("status") || "all").toLowerCase();
  if (!STATUSES.has(status)) {
    return invalid({ ok: false, status: 400, body: { error: "status must be all, registered or cancelled.", code: "invalid_status" } });
  }
  const limit = validateLimit(searchParams, 10, 25);
  return withX402(req, { price: PRICE.companySearch, description: `Business name search: ${v.value}` }, async () => {
    try {
      const matches = await searchBusinessNames(v.value, limit, status as BnStatusFilter);
      return dataResponse({ query: v.value, status, count: matches.length, matches }, ["business_names"]);
    } catch (e) {
      return storeError(e);
    }
  });
}
