import { NextResponse } from "next/server";
import { getNemNotices } from "@/lib/energy";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";
import { energyUnavailable } from "@/lib/upstream-health";

export const dynamic = "force-dynamic";

/** GET /au-energy/notices — recent AEMO market notices */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const limit = url.searchParams.get("limit")
    ? Number(url.searchParams.get("limit"))
    : undefined;

  return withX402(
    req,
    { price: PRICE.energyNotices, description: "AEMO NEM market notices" },
    async () => {
      try {
        const data = await getNemNotices({ limit });
        return NextResponse.json(data, {
          headers: { "Cache-Control": "public, max-age=60" },
        });
      } catch (e) {
        return energyUnavailable(e);
      }
    },
  );
}
