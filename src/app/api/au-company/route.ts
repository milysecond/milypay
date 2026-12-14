import { NextResponse } from "next/server";
import { COMPANY_DATA_ROUTES, COVERAGE_NOTES, attributionBlock, datasetMeta, type DatasetKey } from "@/lib/company-data";
import { isThrottled } from "@/lib/throttle";

export const dynamic = "force-dynamic";

/** GET /au-company: free catalogue of the Australian company and business-name routes. */
export async function GET(req: Request) {
  if (await isThrottled(req)) {
    return NextResponse.json({ error: "Rate limit exceeded.", code: "rate_limited", brand: "Milypay" }, { status: 429, headers: { "retry-after": "60" } });
  }
  let meta: Awaited<ReturnType<typeof datasetMeta>> | null = null;
  try {
    meta = await datasetMeta();
  } catch {
    meta = null;
  }
  const asAt: Partial<Record<DatasetKey, string | null>> = {
    companies: meta?.companies?.asAt ?? null,
    business_names: meta?.business_names?.asAt ?? null,
  };
  return NextResponse.json(
    {
      name: "Australian company and business-name data",
      brand: "Milypay",
      free: true,
      baseUrl: "https://api.milypay.xyz",
      demoBaseUrl: "https://milypay.xyz/api",
      pricing: {
        currency: "Human amounts. The same number applies to USDC, USDT and the AUD stablecoins (AUDD, AUDM, dAUD).",
        networks: ["Solana (USDC, USDT, AUDD, AUDM, dAUD)", "Base (USDC, AUDM)"],
        notCharged: "Bad input (invalid ACN or ABN checksum, empty query) returns 400 before payment. Not-found and store errors are not settled.",
      },
      routes: COMPANY_DATA_ROUTES,
      refresh: "Weekly",
      data: {
        companies: meta?.companies ? { asAt: meta.companies.asAt, records: meta.companies.rows } : null,
        businessNames: meta?.business_names ? { asAt: meta.business_names.asAt, records: meta.business_names.rows } : null,
      },
      coverage: COVERAGE_NOTES,
      sample: "https://milypay.xyz/api/au-company/sample",
      terms: "https://milypay.xyz/terms#data-licences",
      ...attributionBlock(["companies", "business_names"], asAt),
    },
    { headers: { "Cache-Control": "public, max-age=3600", "x-data-licence": "CC-BY-3.0-AU" } },
  );
}
