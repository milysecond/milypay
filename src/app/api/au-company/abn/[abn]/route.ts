import { companyByAbn, validateAbn } from "@/lib/company-data";
import { PRICE } from "@/lib/prices";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /au-company/abn/{abn}: the company that holds an ABN (same record as the ACN lookup). */
export async function GET(req: Request, { params }: { params: Promise<{ abn: string }> }) {
  const v = validateAbn((await params).abn);
  if (!v.ok) return invalid(v);
  const abn = v.value;
  return withX402(req, { price: PRICE.companyLookup, description: `Company lookup for ABN ${abn}` }, async () => {
    try {
      const company = await companyByAbn(abn);
      if (!company) {
        return dataResponse(
          {
            error: "No company holds this ABN in the current register snapshot. You were not charged.",
            code: "not_found",
            abn,
            hint: "Sole traders, trusts and partnerships have ABNs but no company record. Try /au-business-names/{abn} or /au-business/abn/{abn}.",
          },
          ["companies"],
          { status: 404 },
        );
      }
      return dataResponse({ ...company }, company.businessNames.length ? ["companies", "business_names"] : ["companies"]);
    } catch (e) {
      return storeError(e);
    }
  });
}
