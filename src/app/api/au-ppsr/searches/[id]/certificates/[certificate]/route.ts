import { NextResponse } from "next/server";
import { fetchCertificate, isSafeId, ppsrConfig, tokenFromRequest, verifySearchToken } from "@/lib/ppsr";
import { NO_STORE, jsonError, notConfigured, upstreamFailure } from "@/lib/ppsr-http";
import { isThrottled } from "@/lib/throttle";

export const dynamic = "force-dynamic";

/** GET /au-ppsr/searches/{searchId}/certificates/{certificateNumber}?token= : certificate PDF. Free with the buyer token. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; certificate: string }> },
) {
  const { id, certificate } = await params;
  if (!isSafeId(id) || !isSafeId(certificate)) return jsonError(400, "invalid_id", "Invalid search or certificate id.");
  const tok = await verifySearchToken(tokenFromRequest(req), id);
  if (!tok) {
    return jsonError(401, "token_required", "Valid buyer token required (?token= from the search response, or X-Search-Token header).");
  }
  const cfg = ppsrConfig(tok.env);
  if (!cfg) return notConfigured();
  if (await isThrottled(req)) return jsonError(429, "rate_limited", "Rate limit exceeded.", {}, { "retry-after": "60" });
  try {
    const c = await fetchCertificate(cfg, id, certificate);
    if (c.kind === "pending") {
      return NextResponse.json(
        { brand: "Milypay", service: "au-ppsr", searchId: id, certificateNumber: certificate, status: "processing", hint: "Certificate is still being generated. Retry in a few seconds." },
        { status: 202, headers: { ...NO_STORE, "retry-after": "5" } },
      );
    }
    return new NextResponse(c.bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="security-interest-certificate-${certificate}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return upstreamFailure(e);
  }
}
