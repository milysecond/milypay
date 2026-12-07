import { NextResponse } from "next/server";
import { lookupAbn } from "@/lib/abr";
import { attributionBlock, attributionHeader, asAtMap, businessNamesByAbn, storeConfigured, validateAbn, type DatasetKey } from "@/lib/company-data";
import { invalid } from "@/lib/company-data-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ abn: string }> },
) {
  const v = validateAbn((await params).abn);
  if (!v.ok) return invalid(v);
  const abn = v.value;
  return withX402(
    req,
    { price: PRICE.businessAbn, description: `ABN lookup for ${abn}` },
    async () => {
      try {
        const result = await lookupAbn(abn);
        if ("error" in result) {
          return NextResponse.json(result, { status: 404 });
        }
        // Enrich with the bulk register: company status and business names with dates.
        if (storeConfigured()) {
          try {
            const reg = await businessNamesByAbn(abn);
            if (reg.company || reg.businessNames.length) {
              const keys: DatasetKey[] = [];
              if (reg.company) keys.push("companies");
              if (reg.businessNames.length) keys.push("business_names");
              const asAt = await asAtMap();
              return NextResponse.json(
                { ...result, register: { company: reg.company, businessNames: reg.businessNames }, ...attributionBlock(keys, asAt) },
                { headers: { "Cache-Control": "public, max-age=86400", "x-data-source": attributionHeader(keys) } },
              );
            }
          } catch (e) {
            console.error("abn enrichment failed", e instanceof Error ? e.message : e);
          }
        }
        return NextResponse.json(result, {
          headers: { "Cache-Control": "public, max-age=86400" },
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "lookup failed";
        const status = msg.includes("ABR_GUID") ? 503 : 502;
        return NextResponse.json({ error: msg }, { status });
      }
    },
  );
}
