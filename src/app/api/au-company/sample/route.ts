import { NextResponse } from "next/server";
import { companyByAcn, searchBusinessNames } from "@/lib/company-data";
import { dataResponse, storeError } from "@/lib/company-data-http";
import { isThrottled } from "@/lib/throttle";

export const dynamic = "force-dynamic";

/**
 * GET /au-company/sample: free. Real responses for a fixed set of records so agents can
 * see the exact shape before paying: an ACN lookup, a business-name search and a
 * deregistered company. Never takes caller input.
 */
export async function GET(req: Request) {
  if (await isThrottled(req)) {
    return NextResponse.json({ error: "Rate limit exceeded.", code: "rate_limited", brand: "Milypay" }, { status: 429, headers: { "retry-after": "60" } });
  }
  try {
    const [acnLookup, businessNames, deregistered] = await Promise.all([
      companyByAcn("004028077"),
      searchBusinessNames("smith plumbing", 3, "all"),
      companyByAcn("004434904"),
    ]);
    return dataResponse(
      {
        free: true,
        note: "Fixed sample records. Paid routes return the same shapes for any ACN, ABN or name.",
        samples: {
          "GET /au-company/acn/004028077": acnLookup,
          "GET /au-company/business-names/search?q=smith plumbing&limit=3": { query: "smith plumbing", count: businessNames.length, matches: businessNames },
          "GET /au-company/acn/004434904 (deregistered)": deregistered,
        },
        catalogue: "https://milypay.xyz/api/au-company",
      },
      ["companies", "business_names"],
      { maxAge: 86400 },
    );
  } catch (e) {
    return storeError(e);
  }
}
