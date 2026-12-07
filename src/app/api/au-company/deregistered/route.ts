import { searchCompanies, validateLimit, validateQuery } from "@/lib/company-data";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /au-company/deregistered?q=&limit=: deregistered companies by name, with deregistration dates. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const v = validateQuery(searchParams, ["q", "name"]);
  if (!v.ok) return invalid(v);
  const limit = validateLimit(searchParams, 10, 25);
  return withX402(req, { price: PRICE.companySearch, description: `Deregistered company search: ${v.value}` }, async () => {
    try {
      const matches = await searchCompanies(v.value, limit, "deregistered");
      return dataResponse(
        { query: v.value, count: matches.length, matches, note: "Covers companies deregistered in roughly the last 12 months." },
        ["companies"],
      );
    } catch (e) {
      return storeError(e);
    }
  });
}
