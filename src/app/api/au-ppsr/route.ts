import { NextResponse } from "next/server";
import { PPSR_SEARCH_PRICE, ppsrConfigured, ppsrEnvFromRequest } from "@/lib/ppsr";

export const dynamic = "force-dynamic";

/** GET /au-ppsr: free catalogue of Australian security-interest and vehicle encumbrance searches. */
export async function GET(req: Request) {
  const environment = ppsrEnvFromRequest(req);
  return NextResponse.json(
    {
      name: "Australian personal property security-interest and vehicle encumbrance searches",
      brand: "Milypay",
      service: "au-ppsr",
      baseUrl: "https://api.milypay.xyz",
      demoBaseUrl: "https://milypay.xyz/api",
      available: ppsrConfigured(environment),
      environment,
      price: PPSR_SEARCH_PRICE,
      pricing: {
        currency: "Human amounts. The same number applies to USDC, USDT and the AUD stablecoins.",
        perSearch: PPSR_SEARCH_PRICE,
        notCharged:
          "Invalid input returns 400, and an unavailable search service returns 503, before any payment challenge. Failed searches are not settled. Status and certificate retrieval with the buyer token are free.",
      },
      routes: [
        { method: "GET", path: "/au-ppsr", price: "0" },
        { method: "GET", path: "/au-ppsr/sample", price: "0" },
        {
          method: "GET | POST",
          path: "/au-ppsr/organisation?acn={acn} | ?abn={abn} | ?arbn={arbn} | ?arsn={arsn}",
          price: PPSR_SEARCH_PRICE,
          description: "Organisation grantor search: security interests registered against an organisation.",
        },
        {
          method: "GET | POST",
          path: "/au-ppsr/serial?vin={vin} | ?serial={serial}&type=chassis|hin|aircraft",
          price: PPSR_SEARCH_PRICE,
          description:
            "Serial-number search: security interests over a vehicle (VIN or chassis), boat (HIN) or aircraft, with vehicle details where available.",
        },
        {
          method: "GET | POST",
          path: "/au-ppsr/registration?number={registrationNumber}",
          price: PPSR_SEARCH_PRICE,
          description: "Look up one security-interest registration by its 15-digit registration number.",
        },
        {
          method: "GET",
          path: "/au-ppsr/searches/{searchId}?token={token}",
          price: "0 (buyer token)",
          description: "Poll a search that was still processing (HTTP 202).",
        },
        {
          method: "GET",
          path: "/au-ppsr/searches/{searchId}/certificates/{certificateNumber}?token={token}",
          price: "0 (buyer token)",
          description: "Download a search certificate (PDF).",
        },
      ],
      notOffered: "Individual grantor searches are not offered.",
      sample: "https://milypay.xyz/api/au-ppsr/sample",
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
