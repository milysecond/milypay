import { NextResponse } from "next/server";
import { lookupAbn } from "@/lib/abr";
import { ABR_ATTRIBUTION } from "@/lib/attribution";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ abn: string }> },
) {
  const { abn } = await params;
  return withX402(
    req,
    { price: "0.002", description: `ABN lookup for ${abn}` },
    async () => {
      try {
        const result = await lookupAbn(abn);
        if ("error" in result) {
          return NextResponse.json(result, { status: 404 });
        }
        return NextResponse.json(result, {
          headers: { "Cache-Control": "public, max-age=86400", "x-data-source": ABR_ATTRIBUTION },
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "lookup failed";
        const status = msg.includes("ABR_GUID") ? 503 : 502;
        return NextResponse.json({ error: msg }, { status });
      }
    },
  );
}
