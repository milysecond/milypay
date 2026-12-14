import { NextResponse } from "next/server";
import { ACCELEON_ENV, PRICES, UAT_NOTICE } from "@/lib/acceleon";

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
        { method: "GET", path: "/au-company-extract/search?name={name}", price: PRICES.search },
        { method: "GET", path: "/au-company-extract/company/{nni}", price: PRICES.details },
        { method: "GET", path: "/au-company-extract/business/{nni}", price: PRICES.details },
        { method: "POST", path: "/au-company-extract/purchase", price: `${PRICES.purchaseCurrent} current / ${PRICES.purchaseHistorical} current+historical`, alwaysPaid: true },
        { method: "GET", path: "/au-company-extract/status/{extractId}?token=", price: "0 (buyer token)" },
        { method: "GET", path: "/au-company-extract/extract/{extractId}?token=&pdf=1", price: "0 (buyer token)" },
      ],
      pricingNote:
        "Test prices only. Production pricing will exceed the supplier's A$12 (current) / A$23 (current + historical) per-extract cost.",
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
