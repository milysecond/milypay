import { NextResponse } from "next/server";
import { parseTillQuery, tillEnabled } from "@/lib/till";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

function comingSoon() {
  return NextResponse.json({ error: "coming soon", code: "coming_soon" }, { status: 404 });
}

async function saleParams(req: Request): Promise<URLSearchParams> {
  const url = new URL(req.url);
  if (req.method !== "POST") return url.searchParams;
  const type = req.headers.get("content-type") || "";
  if (!type.includes("application/json")) return url.searchParams;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return url.searchParams;
  const params = new URLSearchParams(url.searchParams);
  for (const key of ["amount", "till", "ref", "venue"] as const) {
    if (!params.get(key) && body[key] != null) params.set(key, String(body[key]));
  }
  return params;
}

async function handle(req: Request) {
  if (!tillEnabled()) return comingSoon();
  const params = await saleParams(req);
  const parsed = parseTillQuery(params);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error, code: "invalid_till" }, { status: 400 });
  }
  const { sale } = parsed;
  return withX402(
    req,
    {
      price: sale.amount,
      description: sale.description,
      alwaysPaid: true,
      asset: "AUDM",
    },
    async () =>
      NextResponse.json({
        venue: sale.venue,
        till: sale.till,
        ref: sale.ref,
        amount: sale.amount,
        currency: "AUD",
        gstInclusive: true,
        gst: sale.gst,
        pricesIncludeGst: true,
      }),
  );
}

export const GET = handle;
export const POST = handle;
