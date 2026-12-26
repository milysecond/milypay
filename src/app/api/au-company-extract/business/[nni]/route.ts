import { NextResponse } from "next/server";
import { PRICES, isSafeNni, normalizeNni, okJson, organisationDetails, relayFail } from "@/lib/acceleon";
import { expectsPaymentChallenge, withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ nni: string }> }) {
  const nni = normalizeNni(decodeURIComponent((await params).nni));
  const invalidNni = !isSafeNni(nni);
  const badRequest = () => NextResponse.json({ error: "Invalid NNI (alphanumeric, up to 32 chars)" }, { status: 400 });
  // Unpaid probe on the paid host: 402 payment terms first; otherwise validate before the gate.
  if (invalidNni && !expectsPaymentChallenge(req)) return badRequest();
  return withX402(req, { price: PRICES.details, description: `Business name details (test) ${nni}` }, async () => {
    if (invalidNni) return badRequest();
    try {
      const raw = (await organisationDetails("business", nni)) as Record<string, unknown> | null;
      return okJson({
        kind: "business",
        nni,
        canPurchaseCurrent: raw?.CanPurchaseCurrentExtract ?? null,
        canPurchaseHistorical: raw?.CanPurchaseCurrentAndHistoricalExtract ?? null,
        purchase: { method: "POST", path: "/au-company-extract/purchase", body: { nni, kind: "business", type: "current" } },
        details: raw?.Details ?? null,
        formerNames: raw?.FormerNames ?? [],
        raw,
      });
    } catch (e) {
      return relayFail(e);
    }
  });
}
