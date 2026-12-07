import { NextResponse } from "next/server";
import { directorIdCheck } from "@/lib/checkify";
import { checkifyFail } from "@/lib/checkify-http";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || url.searchParams.get("director_id") || "";
  if (!id) {
    return NextResponse.json({ error: "Missing id", example: "/au-check/director-id?id=036123456789010", notice: "Checksum only — not a live registry lookup." }, { status: 400 });
  }
  return withX402(req, { price: PRICE.checkDirectorId, description: "Director ID checksum" }, async () => {
    try {
      const data = await directorIdCheck(id);
      return NextResponse.json({ brand: "Milypay", source: "Milypay", notice: "Structural validity only.", data });
    } catch (e) {
      return checkifyFail(e, "Invalid Director ID: expected 15 digits, e.g. 036123456789010");
    }
  });
}
