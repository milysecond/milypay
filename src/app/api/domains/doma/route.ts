import { NextResponse } from "next/server";
import { listDomaProducts } from "@/lib/doma";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /domains/doma */
export async function GET(req: Request) {
  return withX402(
    req,
    { price: PRICE.doma, description: "Doma domains catalogue" },
    async () =>
      NextResponse.json(listDomaProducts(), {
        headers: { "Cache-Control": "public, max-age=120" },
      }),
  );
}
