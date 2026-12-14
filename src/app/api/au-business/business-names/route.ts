import { NextResponse } from "next/server";
import { searchBusinessNames } from "@/lib/abr";
import { ABR_ATTRIBUTION } from "@/lib/attribution";
import { COMPANY_LAYER_PRICES } from "@/lib/company-layer";
import { withCompanyDataLayer } from "@/lib/company-layer-gate";

export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "public, max-age=3600",
  "x-data-source": ABR_ATTRIBUTION,
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const name = url.searchParams.get("name") || url.searchParams.get("q") || "";
  const max = Number(url.searchParams.get("maxResults") || "10");
  return withCompanyDataLayer(
    req,
    {
      price: COMPANY_LAYER_PRICES.businessNames,
      description: `Business name search: ${name.slice(0, 80)}`,
      attribution: ABR_ATTRIBUTION,
    },
    async () => {
      try {
        const result = await searchBusinessNames(name, Number.isFinite(max) ? max : 10);
        if ("error" in result) {
          return NextResponse.json(
            { ...result, attribution: ABR_ATTRIBUTION },
            { status: 400, headers: { "Cache-Control": "no-store", "x-data-source": ABR_ATTRIBUTION } },
          );
        }
        return NextResponse.json(result, { headers: HEADERS });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "search failed";
        const status = msg.includes("ABR_GUID") ? 503 : 502;
        return NextResponse.json(
          { error: msg, attribution: ABR_ATTRIBUTION },
          { status, headers: { "Cache-Control": "no-store", "x-data-source": ABR_ATTRIBUTION } },
        );
      }
    },
  );
}
