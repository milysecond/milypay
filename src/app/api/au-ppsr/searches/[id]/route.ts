import { NextResponse } from "next/server";
import {
  PpsrUpstreamError,
  getSearch,
  isSafeId,
  ppsrConfig,
  searchFromLabel,
  shapeResult,
  tokenFromRequest,
  verifySearchToken,
} from "@/lib/ppsr";
import { NO_STORE, jsonError, notConfigured, upstreamFailure } from "@/lib/ppsr-http";
import { isThrottled } from "@/lib/throttle";

export const dynamic = "force-dynamic";

/** GET /au-ppsr/searches/{searchId}?token= : poll a paid search. Free with the buyer token. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSafeId(id)) return jsonError(400, "invalid_search_id", "Invalid search id.");
  const tok = await verifySearchToken(tokenFromRequest(req), id);
  if (!tok) {
    return jsonError(401, "token_required", "Valid buyer token required (?token= from the search response, or X-Search-Token header).");
  }
  const cfg = ppsrConfig(tok.env);
  if (!cfg) return notConfigured();
  if (await isThrottled(req)) return jsonError(429, "rate_limited", "Rate limit exceeded. Poll every 3-5s.", {}, { "retry-after": "5" });
  try {
    const up = await getSearch(cfg, id);
    if (up.status === "failed") {
      return jsonError(502, "search_failed", "The security-interest search failed.", { searchId: id, status: "failed" });
    }
    const out = shapeResult(searchFromLabel(tok.k), up, { searchId: id, token: tokenFromRequest(req) }, tok.env);
    return NextResponse.json(out, { status: up.status === "pending" ? 202 : 200, headers: NO_STORE });
  } catch (e) {
    if (e instanceof PpsrUpstreamError && e.status === 404) return jsonError(404, "not_found", "Search not found.");
    return upstreamFailure(e);
  }
}
