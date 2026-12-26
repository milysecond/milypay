import { NextResponse } from "next/server";
import {
  PRICES,
  isSafeNni,
  normalizeNni,
  okJson,
  purchaseExtract,
  relayFail,
  signExtractToken,
  type OrgKind,
} from "@/lib/acceleon";
import { expectsPaymentChallenge, withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

type Body = { nni?: string; acn?: string; kind?: string; type?: string; notes?: string };

/**
 * Buy a company extract (test mode). Always paid via x402.
 * Body: { nni, kind: "company"|"business", type: "current"|"historical", notes? }
 * Returns the extract ID plus a signed buyer token for status + download.
 * The handler runs after x402 /verify; if the upstream purchase fails the
 * response is non-2xx and the payment is NOT settled.
 */
export async function POST(req: Request) {
  // Unpaid probe: answer with 402 payment terms before validating the body.
  // With a payment credential present, validate first so a bad request is never charged.
  const unpaidProbe = expectsPaymentChallenge(req, { alwaysPaid: true });
  let body: Body = {};
  let bodyError: NextResponse | null = null;
  try {
    body = (await req.json()) as Body;
  } catch {
    bodyError = NextResponse.json({ error: "JSON body required: {\"nni\":\"695484756\",\"kind\":\"company\",\"type\":\"current\"}" }, { status: 400 });
  }
  const nni = normalizeNni(String(body?.nni || body?.acn || ""));
  const kind: OrgKind = body?.kind === "business" ? "business" : "company";
  const type = (body?.type || "current").toLowerCase();
  if (!bodyError && !isSafeNni(nni)) bodyError = NextResponse.json({ error: "nni required (ACN for companies)" }, { status: 400 });
  if (!bodyError && type !== "current" && type !== "historical") {
    bodyError = NextResponse.json({ error: "type must be current or historical" }, { status: 400 });
  }
  if (bodyError && !unpaidProbe) return bodyError;
  const isCurrent = type !== "historical";
  const price = isCurrent ? PRICES.purchaseCurrent : PRICES.purchaseHistorical;

  return withX402(
    req,
    {
      price,
      description: `Company extract ${kind} ${type} (test) ${nni}`,
      alwaysPaid: true,
    },
    async () => {
      if (bodyError) return bodyError;
      try {
        const notes = `milypay x402 ${new Date().toISOString()}`;
        const extractId = await purchaseExtract(kind, nni, isCurrent, notes);
        const { token, expiresAt } = await signExtractToken(extractId, kind, nni);
        const q = `token=${encodeURIComponent(token)}`;
        return okJson(
          {
            extractId,
            kind,
            nni,
            type: isCurrent ? "current" : "current+historical",
            token,
            tokenExpiresAt: expiresAt,
            statusUrl: `/au-company-extract/status/${extractId}?${q}`,
            downloadUrl: `/au-company-extract/extract/${extractId}?${q}`,
            pdfUrl: `/au-company-extract/extract/${extractId}?${q}&format=pdf`,
            hint: "Keep the token: it is the only way to fetch this extract. Poll statusUrl every 5-10s until Complete.",
          },
          { "x-extract-id": extractId },
        );
      } catch (e) {
        return relayFail(e);
      }
    },
  );
}

export async function GET() {
  return NextResponse.json(
    {
      error: "Use POST with JSON body",
      example: { nni: "695484756", kind: "company", type: "current" },
      prices: { current: PRICES.purchaseCurrent, historical: PRICES.purchaseHistorical },
      docs: "https://milypay.xyz/docs#company-extract",
    },
    { status: 405, headers: { Allow: "POST" } },
  );
}
