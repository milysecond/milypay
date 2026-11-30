import { NextResponse } from "next/server";
import { lookupByAcn } from "@/lib/asic";
import { COMPANY_DATA_PRICES, attributionFor, companyByAcn, storeConfigured, validateAcn } from "@/lib/company-data";
import { dataResponse, invalid, storeError } from "@/lib/company-data-http";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/**
 * GET /au-company/acn/{acn}: company record with status, deregistration date, former
 * names, business names held and change history. Bad ACNs (format or check digit)
 * return 400 before any payment challenge.
 */
export async function GET(req: Request, { params }: { params: Promise<{ acn: string }> }) {
  const v = validateAcn((await params).acn);
  if (!v.ok) return invalid(v);
  const acn = v.value;
  return withX402(req, { price: COMPANY_DATA_PRICES.lookup, description: `Company lookup for ACN ${acn}` }, async () => {
    try {
      if (!storeConfigured()) {
        // Legacy store (older snapshot) until the bulk store is bound.
        const result = await lookupByAcn(acn);
        if ("error" in result) return NextResponse.json({ ...result, charged: false }, { status: 404 });
        return NextResponse.json({ ...result, attribution: attributionFor("companies") });
      }
      const company = await companyByAcn(acn);
      if (!company) {
        return dataResponse(
          {
            error: "No company with this ACN in the current register snapshot. You were not charged.",
            code: "not_found",
            acn,
            hint: "Companies deregistered more than about 12 months ago drop out of the snapshot.",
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
