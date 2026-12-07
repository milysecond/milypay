import { NextResponse } from "next/server";
import { businessNameCheck } from "@/lib/checkify";
import { checkifyFail } from "@/lib/checkify-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const name = url.searchParams.get("name") || url.searchParams.get("q") || "";
  if (!name) {
    return NextResponse.json({ error: "Missing name", example: "/au-check/business-name?name=The+Coffee+Collective" }, { status: 400 });
  }
  return withX402(req, { price: PRICE.checkBusinessName, description: `Business name ${name.slice(0, 32)}` }, async () => {
    try {
      const data = await businessNameCheck(name);
      return NextResponse.json({ brand: "Milypay", source: "Milypay", data });
    } catch (e) {
      return checkifyFail(e);
    }
  });
}
