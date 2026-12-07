import { NextResponse } from "next/server";
import { plateCatalogue } from "@/lib/plates";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /au-plates: supported states, rules, prices (catalogue). */
export async function GET(req: Request) {
  return withX402(req, { price: PRICE.plates, description: "AU plates catalogue" }, async () =>
    NextResponse.json(plateCatalogue(), { headers: { "Cache-Control": "public, max-age=3600" } }),
  );
}
