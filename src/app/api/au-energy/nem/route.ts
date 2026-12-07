import { NextResponse } from "next/server";
import { getNemSummary } from "@/lib/energy";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";
import { energyUnavailable } from "@/lib/upstream-health";

export const dynamic = "force-dynamic";

/** GET /au-energy/nem — all NEM regions live price + demand */
export async function GET(req: Request) {
  return withX402(
    req,
    { price: PRICE.energyNem, description: "AEMO NEM live summary all regions" },
    async () => {
      try {
        const data = await getNemSummary();
        return NextResponse.json(data, {
          headers: { "Cache-Control": "public, max-age=30" },
        });
      } catch (e) {
        return energyUnavailable(e);
      }
    },
  );
}
