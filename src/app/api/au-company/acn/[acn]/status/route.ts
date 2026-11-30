import { NextResponse } from "next/server";
import { companyStatus } from "@/lib/asic";
import { ASIC_ATTRIBUTION } from "@/lib/attribution";
import { COMPANY_LAYER_PRICES } from "@/lib/company-layer";
import { withCompanyDataLayer } from "@/lib/company-layer-gate";

export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "public, max-age=86400",
  "x-data-source": ASIC_ATTRIBUTION,
};

export async function GET(req: Request, { params }: { params: Promise<{ acn: string }> }) {
  const { acn } = await params;
  return withCompanyDataLayer(
    req,
    {
      price: COMPANY_LAYER_PRICES.status,
      description: `Deregistered status for ACN ${acn}`,
      attribution: ASIC_ATTRIBUTION,
    },
    async () => {
      try {
        const result = await companyStatus(acn);
        if ("error" in result) {
          const status = result.error.includes("must be") ? 400 : 404;
          return NextResponse.json(
            { ...result, attribution: ASIC_ATTRIBUTION },
            { status, headers: { "Cache-Control": "no-store", "x-data-source": ASIC_ATTRIBUTION } },
          );
        }
        return NextResponse.json({ ...result, attribution: ASIC_ATTRIBUTION }, { headers: HEADERS });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "lookup failed";
        const status = msg.includes("TURSO") ? 503 : 502;
        return NextResponse.json(
          { error: msg, attribution: ASIC_ATTRIBUTION },
          { status, headers: { "Cache-Control": "no-store", "x-data-source": ASIC_ATTRIBUTION } },
        );
      }
    },
  );
}
