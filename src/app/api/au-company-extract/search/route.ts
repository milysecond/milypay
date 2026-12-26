import { NextResponse } from "next/server";
import { PRICES, okJson, relayFail, searchOrganisations } from "@/lib/acceleon";
import { expectsPaymentChallenge, withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const name = (url.searchParams.get("name") || url.searchParams.get("q") || "").trim();
  const invalidName = name.length < 2 || name.length > 120;
  const badRequest = () =>
    NextResponse.json(
      { error: "name query param required (2-120 chars). Search is by name only.", example: "/au-company-extract/search?name=milysec" },
      { status: 400 },
    );
  // Unpaid probe on the paid host: return 402 payment terms before validating.
  // Otherwise (payment presented, or free demo host) reject bad input before the gate.
  if (invalidName && !expectsPaymentChallenge(req)) return badRequest();
  return withX402(req, { price: PRICES.search, description: `Organisation search (test) ${name.slice(0, 24)}` }, async () => {
    if (invalidName) return badRequest();
    try {
      const raw = (await searchOrganisations(name)) as Record<string, unknown> | null;
      const company = Array.isArray(raw?.CompanyResults) ? raw!.CompanyResults : [];
      const business = Array.isArray(raw?.BusinessResults) ? raw!.BusinessResults : [];
      const other = Object.fromEntries(
        Object.entries(raw || {}).filter(([k]) => k !== "CompanyResults" && k !== "BusinessResults"),
      );
      return okJson({ query: name, companyResults: company, businessResults: business, ...other });
    } catch (e) {
      return relayFail(e);
    }
  });
}
