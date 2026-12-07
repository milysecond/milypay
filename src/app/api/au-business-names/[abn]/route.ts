import { businessNamesByAbn, validateAbn } from "@/lib/company-data";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /au-business-names/{abn}: every business name held by an ABN, with status and dates. */
export async function GET(req: Request, { params }: { params: Promise<{ abn: string }> }) {
  const v = validateAbn((await params).abn);
  if (!v.ok) return invalid(v);
  const abn = v.value;
  return withX402(req, { price: PRICE.companyLookup, description: `Business names for ABN ${abn}` }, async () => {
    try {
      const r = await businessNamesByAbn(abn);
      if (!r.businessNames.length) {
        return dataResponse(
          { error: "No business names registered to this ABN in the current snapshot. You were not charged.", code: "not_found", abn },
          ["business_names"],
          { status: 404 },
        );
      }
      const registered = r.businessNames.filter((b) => b.registered).length;
      return dataResponse(
        { abn, company: r.company, count: r.businessNames.length, registered, cancelled: r.businessNames.length - registered, businessNames: r.businessNames, history: r.history },
        r.company ? ["business_names", "companies"] : ["business_names"],
      );
    } catch (e) {
      return storeError(e);
    }
  });
}
