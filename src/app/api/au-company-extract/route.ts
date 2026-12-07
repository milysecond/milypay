import { NextResponse } from "next/server";
import { ACCELEON_ENV, UAT_NOTICE } from "@/lib/acceleon";
import { PRICE } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      brand: "Milypay",
      service: "au-company-extract",
      title: "Australian company and business extracts",
      environment: ACCELEON_ENV,
      testMode: true,
      notice: UAT_NOTICE,
      docs: "https://milypay.xyz/docs#company-extract",
      flow: [
        "GET /au-company-extract/search?name= -> pick an NNI (ACN for companies)",
        "GET /au-company-extract/company/{nni} -> check canPurchaseCurrent / canPurchaseHistorical",
        "POST /au-company-extract/purchase {nni, kind, type} (x402) -> extractId + token",
        "GET /au-company-extract/status/{extractId}?token= until Complete",
        "GET /au-company-extract/extract/{extractId}?token=&pdf=1 (or format=pdf)",
      ],
      endpoints: [
        { method: "GET", path: "/au-company-extract/search?name={name}", price: PRICE.extractSearch },
        { method: "GET", path: "/au-company-extract/company/{nni}", price: PRICE.extractDetails },
        { method: "GET", path: "/au-company-extract/business/{nni}", price: PRICE.extractDetails },
        { method: "POST", path: "/au-company-extract/purchase", price: `${PRICE.extractCurrent} current / ${PRICE.extractHistorical} current+historical`, alwaysPaid: true },
        { method: "GET", path: "/au-company-extract/status/{extractId}?token=", price: "0 (buyer token)" },
        { method: "GET", path: "/au-company-extract/extract/{extractId}?token=&pdf=1", price: "0 (buyer token)" },
      ],
      pricingNote:
        "Test prices only. Production pricing will exceed the supplier's A$12 (current) / A$23 (current + historical) per-extract cost.",
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
