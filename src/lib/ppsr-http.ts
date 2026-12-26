// HTTP helpers shared by the /au-ppsr routes.

import { NextResponse } from "next/server";
import { isThrottled } from "./throttle";
import { withX402 } from "./x402";
import {
  PPSR_SEARCH_PRICE,
  PpsrUpstreamError,
  ppsrConfig,
  ppsrEnvFromRequest,
  runSearch,
  searchLabel,
  shapeResult,
  signSearchToken,
  type Invalid,
  type PpsrSearch,
  type Valid,
} from "./ppsr";

export const NO_STORE = { "Cache-Control": "no-store" };

export function jsonError(
  status: number,
  code: string,
  error: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) {
  return NextResponse.json({ error, code, brand: "Milypay", ...extra }, { status, headers: { ...NO_STORE, ...headers } });
}

export function notConfigured() {
  return jsonError(
    503,
    "UPSTREAM_NOT_CONFIGURED",
    "Australian security-interest searches are not available yet. You were not charged.",
    { sample: "/au-ppsr/sample" },
    { "retry-after": "3600" },
  );
}

export function upstreamFailure(e: unknown) {
  if (e instanceof PpsrUpstreamError) {
    const suffix = e.status === 404 ? "" : " You were not charged.";
    return jsonError(e.status, e.code, `${e.message}${suffix}`, {}, e.status === 503 ? { "retry-after": "60" } : {});
  }
  return jsonError(502, "upstream_error", "The security-interest search failed. You were not charged.");
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown> | null | undefined> {
  if (req.method !== "POST") return undefined;
  const text = await req.text().catch(() => "");
  if (!text.trim()) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Validator = (params: URLSearchParams, body?: Record<string, unknown> | null) => Valid<PpsrSearch> | Invalid;

/**
 * Shared search flow:
 *  1. validate input (400 before any payment challenge)
 *  2. upstream configured for this host? (503 UPSTREAM_NOT_CONFIGURED before payment)
 *  3. x402 gate (paid host only)
 *  4. create + poll upstream; failed searches return 502 so payment is not settled
 */
export async function handleSearch(req: Request, validate: Validator, description: string): Promise<NextResponse> {
  const url = new URL(req.url);
  const body = await readJsonBody(req);
  if (body === null) {
    return jsonError(400, "invalid_json", "JSON object body required.");
  }
  const check = validate(url.searchParams, body);
  if (!check.ok) return NextResponse.json(check.body, { status: check.status, headers: NO_STORE });

  const environment = ppsrEnvFromRequest(req);
  const cfg = ppsrConfig(environment);
  if (!cfg) return notConfigured();

  if (await isThrottled(req)) {
    return jsonError(429, "rate_limited", "Rate limit exceeded.", { retryAfterSeconds: 60 }, { "retry-after": "60" });
  }

  const search = check.value;
  return withX402(req, { price: PPSR_SEARCH_PRICE, description: `${description} ${searchLabel(search)}` }, async () => {
    try {
      const up = await runSearch(cfg, search);
      if (up.status === "failed") {
        return jsonError(502, "search_failed", "The security-interest search failed. You were not charged.", {
          status: "failed",
        });
      }
      const signed = await signSearchToken(up.requestId, searchLabel(search), environment);
      const links = signed ? { searchId: up.requestId, token: signed.token } : null;
      const out = shapeResult(search, up, links, environment);
      if (signed) out.tokenExpiresAt = signed.expiresAt;
      return NextResponse.json(out, { status: up.status === "pending" ? 202 : 200, headers: NO_STORE });
    } catch (e) {
      return upstreamFailure(e);
    }
  });
}

export function methodNotAllowed(example: Record<string, string>) {
  return NextResponse.json(
    { error: "Use GET with query parameters or POST with a JSON body", example, price: PPSR_SEARCH_PRICE, brand: "Milypay" },
    { status: 405, headers: { Allow: "GET, POST" } },
  );
}
