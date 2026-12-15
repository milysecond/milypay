// x402 payment gate for Milypay.
// Primary: Solana via PayAI facilitator (AUD stables + USDC/USDT).
// Base mainnet (eip155:8453): USDC (EIP-3009) + AUDM (Permit2) when BASE_PAY_TO is set.
// Arc testnet (eip155:5042002): USDC via Circle Facilitator Service when ARC_X402=true.
// Multi-network accepts scaffold: optional Tempo (eip155:4217) when configured.
//
// Spec: client gets HTTP 402 with a base64 PAYMENT-REQUIRED challenge, pays, and retries
// with a PAYMENT-SIGNATURE header (v2) or X-PAYMENT (v1). We /verify, serve, then /settle.
// Docs: https://docs.payai.network/x402
//
// The Solana exact fee payer is read from GET {facilitator}/supported (cached ~60s).
// PAYAI_FEE_PAYER is only a fallback when that endpoint cannot be read.
//
// Config (Worker env / secrets):
//   X402_ENABLED      "true" to enforce payment. Anything else = pass-through (dev/testing).
//   PAYAI_FACILITATOR facilitator base URL (default https://facilitator.payai.network)
//   PAYAI_API_KEY_ID / PAYAI_API_KEY_SECRET  optional paid-tier facilitator auth
//   PAYAI_FEE_PAYER   optional fallback fee payer if /supported is unreachable
//   X402_NETWORK      CAIP-2 default Solana mainnet (legacy single-network override)
//   PAY_TO_WALLET     merchant Solana wallet that receives settlement
//   AUDD_MINT / AUDM_MINT / DAUD_MINT / USDC_MINT / USDT_MINT
//
// Base (optional — advertised only when BASE_PAY_TO is a valid 0x address):
//   BASE_PAY_TO=0x…          EVM receive address on Base
//   BASE_NETWORK             default eip155:8453
//   BASE_USDC / BASE_AUDM    optional token overrides ("" disables). See src/lib/base.ts.
//
// Arc testnet (optional — off in production unless all of these are set):
//   ARC_X402=true            include Arc USDC in 402 challenges
//   ARC_PAY_TO=0x…           receive address on Arc
//   ARC_SELLER_PRIVATE_KEY   key for ARC_PAY_TO (Circle seller proof), or CIRCLE_API_KEY
//   Settlement: https://api.circle.com/v1/facilitator/x402  (not PayAI)
//
// Tempo (optional — only advertised when BOTH are set):
//   TEMPO_X402=true          include Tempo accepts in 402 challenges
//   TEMPO_PAY_TO=0x…         EVM receive address on Tempo
//   TEMPO_NETWORK            default eip155:4217 (mainnet Presto)
//   TEMPO_PATHUSD / TEMPO_USDC  optional token address overrides
//
// NOTE: PayAI facilitator does NOT list Tempo (eip155:4217) as of 2026-08.
// TEMPO_X402 challenges will fail at /verify until a facilitator supports it.
// For live Tempo agent payments today, use MPP (mppx) — see docs/TEMPO.md.

import { NextResponse } from "next/server";
import { isThrottled } from "./throttle";
import { apiError } from "./errors";
import { payaiAuthHeaders } from "./payai-auth";
import {
  TEMPO_MAINNET_CAIP2,
  TEMPO_PATHUSD,
  TEMPO_USDC_E,
  tempoEnabled,
  tempoPayTo,
  tempoNetwork,
} from "./tempo";
import {
  ARC_TESTNET_CAIP2,
  arcAssets,
  arcEnabled,
  arcFacilitatorUrl,
  arcNetwork,
  arcPayTo,
  arcSettlementAuth,
  isArcNetwork,
} from "./arc";
import {
  baseAssets,
  baseEnabled,
  baseNeedsPermit2Sponsoring,
  baseNetwork,
  basePayTo,
  eip2612GasSponsoringExtension,
} from "./base";
import { circleSettle, circleVerify, withPaymentIdentifier } from "./circle-facilitator";
import { solanaAssets, solanaNetwork } from "./settlement-rails";
import { hasMppCredential, mppCharge, mppEnabled, mppStatus } from "./mpp";
import { bazaarResourceMeta, bazaarResourceUrl, buildBazaarExtension } from "./bazaar";
import {
  gstInclusiveDescription,
  recordX402Payment,
  settlementPayer,
  settlementTime,
  settlementTxHash,
} from "./gst-ledger";
import { x402FundingHint } from "./moneygram";
import { isRingPayload, ringEnabled, ringMark, ringRequirements, ringSummary, ringVerify } from "./ring";
import {
  assetsMatch,
  facilitatorFailureReason,
  isSolanaNetwork,
  networksMatch,
  paymentVersion,
  prepareFacilitatorRequest,
  readPaymentHeader,
  receiptExplorerUrl,
  resolveFeePayer,
  toAtomic,
  fallbackFeePayer,
  sanitizeForLog,
  settlementSucceeded,
  verifySucceeded,
  type PaymentRequirements,
} from "./x402-protocol";

const FACILITATOR = process.env.PAYAI_FACILITATOR || "https://facilitator.payai.network";
const SOLANA_NETWORK = solanaNetwork();

/** One accept option in a multi-network 402 challenge. */
type AcceptedAsset = {
  network: string;
  mint: string;
  symbol: string;
  decimals: number;
  payTo: string;
  feePayer?: string;
  /** EVM: EIP-712 domain (name/version) and optional assetTransferMethod. */
  extra?: Record<string, unknown>;
};

function enabled(): boolean {
  return process.env.X402_ENABLED === "true";
}

/** Latin1-safe base64 for Worker btoa (Unicode in descriptions used to 500). */
function b64encode(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

function b64decodeJson<T>(s: string): T {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}


/**
 * All payment rails advertised in 402 accepts[].
 * Solana first (default agent path). Tempo only when TEMPO_X402 + TEMPO_PAY_TO set.
 * `feePayer` is the facilitator's current exact sponsor for SOLANA_NETWORK.
 */
function acceptedAssets(feePayer: string): AcceptedAsset[] {
  const solPayTo = process.env.PAY_TO_WALLET || "";
  const out: AcceptedAsset[] = [];

  if (solPayTo) {
    for (const a of solanaAssets()) {
      out.push({
        network: SOLANA_NETWORK,
        mint: a.mint,
        symbol: a.symbol,
        decimals: a.decimals,
        payTo: solPayTo,
        feePayer,
      });
    }
  }

  // Base mainnet accepts (USDC EIP-3009, AUDM Permit2). Same human price, per-token decimals.
  const basePay = basePayTo();
  if (basePay) {
    const net = baseNetwork();
    for (const a of baseAssets()) {
      out.push({
        network: net,
        mint: a.address,
        symbol: a.symbol,
        decimals: a.decimals,
        payTo: basePay,
        extra: a.extra,
      });
    }
  }

  // Arc testnet USDC (EIP-3009). Circle Facilitator Service settles it. Same human price.
  if (arcEnabled()) {
    const payTo = arcPayTo();
    if (payTo) {
      const net = arcNetwork();
      for (const a of arcAssets()) {
        out.push({
          network: net,
          mint: a.address,
          symbol: a.symbol,
          decimals: a.decimals,
          payTo,
          extra: a.extra,
        });
      }
    }
  }

  // Tempo x402 accepts (experimental — facilitator must support eip155:4217)
  if (tempoEnabled()) {
    const payTo = tempoPayTo()!;
    const net = tempoNetwork();
    const pathUsd = process.env.TEMPO_PATHUSD || TEMPO_PATHUSD;
    const usdcE = process.env.TEMPO_USDC || TEMPO_USDC_E;
    out.push({
      network: net,
      mint: pathUsd,
      symbol: "pathUSD",
      decimals: 6,
      payTo,
    });
    out.push({
      network: net,
      mint: usdcE,
      symbol: "USDC.e",
      decimals: 6,
      payTo,
    });
  }

  return out;
}

function requirementsForAsset(price: string, asset: AcceptedAsset): PaymentRequirements {
  const req: PaymentRequirements = {
    scheme: "exact",
    network: asset.network,
    amount: toAtomic(price, asset.decimals),
    asset: asset.mint,
    payTo: asset.payTo,
    maxTimeoutSeconds: 60,
  };
  const extra: Record<string, unknown> = { ...(asset.extra ?? {}) };
  if (asset.feePayer) extra.feePayer = asset.feePayer;
  if (Object.keys(extra).length) req.extra = extra;
  return req;
}

function allRequirements(price: string, feePayer: string): PaymentRequirements[] {
  return acceptedAssets(feePayer).map((a) => requirementsForAsset(price, a));
}

function challenge(req: Request, price: string, description: string, feePayer: string, paymentError?: string) {
  const resourceUrl = bazaarResourceUrl(req);
  const meta = bazaarResourceMeta(gstInclusiveDescription(description));
  const bazaar = buildBazaarExtension(req, { method: req.method || "GET" });
  const funding = x402FundingHint(price);
  return {
    x402Version: 2,
    error: paymentError || "PAYMENT-SIGNATURE header is required",
    resource: {
      url: resourceUrl,
      description: meta.description,
      mimeType: meta.mimeType,
      serviceName: meta.serviceName,
      tags: meta.tags,
      iconUrl: meta.iconUrl,
    },
    // private-exact (Helius Rings, beta) entries go last; exact-only clients ignore them.
    accepts: [...allRequirements(price, feePayer), ...ringRequirements(price)],
    extensions: {
      ...bazaar,
      // Base AUDM pays via Permit2; this lets @x402/evm clients sign a gasless EIP-2612 permit.
      ...(baseNeedsPermit2Sponsoring() ? eip2612GasSponsoringExtension() : {}),
      milypayFunding: {
        // x402 v2 extensions must have `info`; PayAI /verify rejects the payload otherwise
        // ("Extension 'milypayFunding' missing required 'info' property").
        info: {
          description:
            "How to fund a wallet before settling this 402. Wallet funding does not settle x402.",
          version: "1",
          ...funding,
        },
      },
    },
  };
}

function paymentRequired(
  req: Request,
  price: string,
  description: string,
  feePayer: string,
  paymentError?: string,
): NextResponse {
  const reason = paymentError ? paymentError.slice(0, 400) : undefined;
  const assets = acceptedAssets(feePayer);
  const symbols = [...new Set(assets.map((a) => a.symbol))].join(" / ");
  const networks = [...new Set(assets.map((a) => a.network))];
  const funding = x402FundingHint(price);
  return apiError(
    402,
    "payment_required",
    "Payment Required",
    {
      price: `${price} ${symbols}`,
      priceLabel: `${price} AUD incl. GST`,
      gstInclusive: true,
      description: gstInclusiveDescription(description),
      accepts: assets.map((a) => a.symbol),
      networks,
      payTo: process.env.PAY_TO_WALLET || basePayTo() || arcPayTo() || undefined,
      payToByNetwork: Object.fromEntries(assets.map((a) => [a.network, a.payTo])),
      feePayer,
      basePayTo: basePayTo() || undefined,
      arcPayTo: arcEnabled() ? arcPayTo() || undefined : undefined,
      arcFacilitator: arcEnabled() ? arcFacilitatorUrl() : undefined,
      tempoPayTo: tempoEnabled() ? tempoPayTo() : undefined,
      network: networks[0] || SOLANA_NETWORK,
      facilitator:
        !process.env.PAY_TO_WALLET && !baseEnabled() && arcEnabled() ? arcFacilitatorUrl() : FACILITATOR,
      funding,
      ...(ringEnabled() ? { privateRail: ringSummary() } : {}),
      ...(reason ? { paymentError: reason } : {}),
      howToPay: {
        step1: "If wallet USDC is low, open /fund to top up, then retry",
        step2:
          (baseEnabled()
            ? "Wait for USDC in your Solana wallet, or pay from a Base (eip155:8453) wallet holding USDC or AUDM"
            : "Wait for USDC in your Solana wallet") +
          (arcEnabled() ? ", or pay with USDC on Arc testnet (eip155:5042002)" : ""),
        step3: "Sign x402 payment for the PAYMENT-REQUIRED challenge and retry with PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1)",
      },
      tempo: tempoEnabled()
        ? {
            network: tempoNetwork(),
            caip2: TEMPO_MAINNET_CAIP2,
            note: "Tempo x402 requires facilitator support. Prefer MPP (mppx) for Tempo today.",
          }
        : undefined,
    },
    { "PAYMENT-REQUIRED": b64encode(challenge(req, price, description, feePayer, reason)) },
  );
}

function extractPaidAsset(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const walk = (obj: unknown, depth = 0): string | null => {
    if (!obj || typeof obj !== "object" || depth > 4) return null;
    const rec = obj as Record<string, unknown>;
    if (typeof rec.asset === "string" && rec.asset.length > 20) return rec.asset;
    for (const v of Object.values(rec)) {
      const found = walk(v, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return walk(payload);
}

function extractPaidNetwork(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const walk = (obj: unknown, depth = 0): string | null => {
    if (!obj || typeof obj !== "object" || depth > 4) return null;
    const rec = obj as Record<string, unknown>;
    if (typeof rec.network === "string" && rec.network.length > 3) return rec.network;
    for (const v of Object.values(rec)) {
      const found = walk(v, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return walk(payload);
}

function pickRequirements(price: string, payload: unknown, feePayer: string): PaymentRequirements {
  const accepts = allRequirements(price, feePayer);
  const paidAsset = extractPaidAsset(payload);
  const paidNet = extractPaidNetwork(payload);
  if (paidAsset) {
    const match = accepts.find(
      (a) => assetsMatch(a.asset, paidAsset) && (!paidNet || networksMatch(a.network, paidNet)),
    );
    if (match) return match;
    const byAsset = accepts.find((a) => assetsMatch(a.asset, paidAsset));
    if (byAsset) return byAsset;
  }
  const first = accepts[0];
  if (!first) {
    throw new Error("No settlement assets configured");
  }
  return first;
}

async function currentSolanaFeePayer(): Promise<string> {
  try {
    return await resolveFeePayer(SOLANA_NETWORK, {
      facilitator: FACILITATOR,
      authHeaders: payaiAuthHeaders,
      envFallback: process.env.PAYAI_FEE_PAYER,
    });
  } catch (e) {
    console.error("x402 fee payer lookup failed", e instanceof Error ? e.message : "error");
    return fallbackFeePayer(SOLANA_NETWORK, process.env.PAYAI_FEE_PAYER);
  }
}

async function readFacilitatorBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text.slice(0, 500) };
  }
}

function logFacilitator(op: "verify" | "settle", status: number, body: unknown): void {
  const httpOk = status >= 200 && status < 300;
  const ok = op === "verify" ? verifySucceeded(httpOk, body) : settlementSucceeded(httpOk, body);
  const line = JSON.stringify(sanitizeForLog(body));
  if (ok) console.info(`x402 ${op} response`, status, line);
  else console.error(`x402 ${op} response`, status, line);
}

export interface GateOptions {
  price: string; // human amount e.g. "0.002"
  description: string; // prefer ASCII — Unicode is now safe via TextEncoder b64
  alwaysPaid?: boolean;
}

/**
 * Wrap a route handler with the payment gate.
 * - Free demo host: throttle only
 * - Paid host: MPP (Tempo) when client speaks MPP / ?rail=mpp, else x402 (Solana and Base)
 */
export async function withX402(
  req: Request,
  opts: GateOptions,
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const host = (req.headers.get("host") || "").toLowerCase();
  const paidHost = host.startsWith("api.") || opts.alwaysPaid === true;
  if (opts.alwaysPaid && !enabled() && !mppEnabled()) {
    return apiError(503, "service_unavailable", "This service is temporarily unavailable.");
  }
  if ((!enabled() && !mppEnabled()) || !paidHost) {
    if (await isThrottled(req)) {
      return apiError(
        429,
        "rate_limited",
        "Rate limit exceeded. Slow down, or use api.milypay.xyz with x402 or MPP payment.",
        { retryAfterSeconds: 60 },
        { "retry-after": "60" },
      );
    }
    return handler();
  }

  // --- MPP (Tempo) rail ---
  // Prefer MPP when Authorization: Payment is present or client asks for mpp/tempo.
  // x402 PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1) takes precedence for Solana agents.
  const paymentHeader = readPaymentHeader(req.headers);
  const hasX402Sig = Boolean(paymentHeader);
  if (mppEnabled() && !hasX402Sig) {
    // Only enter MPP path when credential present or explicit rail — avoid stealing x402 clients
    const url = new URL(req.url);
    const rail = (url.searchParams.get("rail") || req.headers.get("x-payment-rail") || "").toLowerCase();
    const wantMpp = hasMppCredential(req) || rail === "mpp" || rail === "tempo";
    if (wantMpp) {
      const mpp = await mppCharge(req, opts.price, { forceChallenge: true });
      if (mpp.kind === "error") {
        return new NextResponse(mpp.response.body, {
          status: mpp.response.status,
          headers: mpp.response.headers,
        });
      }
      if (mpp.kind === "challenge") {
        return new NextResponse(mpp.response.body, {
          status: 402,
          headers: mpp.response.headers,
        });
      }
      if (mpp.kind === "paid") {
        const res = await handler();
        if (!res.ok) return res;
        const paid = mpp.withReceipt(res);
        return paid instanceof NextResponse
          ? paid
          : new NextResponse(paid.body, { status: paid.status, headers: paid.headers });
      }
    }
  }

  // --- x402 (Solana + Base) rail ---
  if (!enabled()) {
    // MPP-only deployment without x402
    if (mppEnabled()) {
      const mpp = await mppCharge(req, opts.price, { forceChallenge: true });
      if (mpp.kind === "challenge") {
        return new NextResponse(mpp.response.body, {
          status: 402,
          headers: mpp.response.headers,
        });
      }
      if (mpp.kind === "paid") {
        const res = await handler();
        const paid = mpp.withReceipt(res);
        return paid instanceof NextResponse
          ? paid
          : new NextResponse(paid.body, { status: paid.status, headers: paid.headers });
      }
    }
    return apiError(503, "payment_not_configured", "Payment not configured");
  }

  const feePayer = process.env.PAY_TO_WALLET ? await currentSolanaFeePayer() : "";

  if (!process.env.PAY_TO_WALLET && !baseEnabled() && !tempoEnabled() && !arcEnabled()) {
    return apiError(503, "payment_not_configured", "Payment not configured");
  }
  if (allRequirements(opts.price, feePayer).length === 0) {
    return apiError(503, "payment_not_configured", "No settlement assets configured");
  }

  if (!paymentHeader) {
    return paymentRequired(req, opts.price, opts.description, feePayer);
  }

  let payload: unknown;
  try {
    payload = b64decodeJson(paymentHeader.raw);
  } catch {
    return paymentRequired(
      req,
      opts.price,
      opts.description,
      feePayer,
      `${paymentHeader.via} header is not valid base64 JSON`,
    );
  }

  // --- Helius Rings private rail (beta): private-exact payload ---
  if (isRingPayload(payload)) {
    if (!ringEnabled()) {
      return paymentRequired(req, opts.price, opts.description, feePayer, "private payments are not enabled");
    }
    return ringGate(req, opts, payload, feePayer, handler);
  }

  const version = paymentVersion(payload);
  const resource = {
    url: bazaarResourceUrl(req),
    description: gstInclusiveDescription(opts.description),
    mimeType: "application/json",
  };
  let reqs = pickRequirements(opts.price, payload, feePayer);

  if (payOnArc(reqs.network)) {
    return settleOnArc(req, opts, payload, reqs, feePayer, version, resource, handler);
  }

  const facilitatorRequest = (requirements: PaymentRequirements) =>
    prepareFacilitatorRequest({
      version,
      payload,
      requirements,
      resource,
      feePayer: isSolanaNetwork(requirements.network) ? feePayer : undefined,
    });

  try {
    const auth = await payaiAuthHeaders();
    const attempt = async (requirements: PaymentRequirements) => {
      const vr = await fetch(`${FACILITATOR}/verify`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify(facilitatorRequest(requirements)),
      });
      const body = await readFacilitatorBody(vr);
      logFacilitator("verify", vr.status, body);
      return { ok: verifySucceeded(vr.ok, body), body, status: vr.status };
    };

    let result = await attempt(reqs);
    if (!result.ok) {
      for (const alt of allRequirements(opts.price, feePayer)) {
        if (assetsMatch(alt.asset, reqs.asset) && networksMatch(alt.network, reqs.network)) continue;
        const altResult = await attempt(alt);
        if (altResult.ok) {
          reqs = alt;
          result = altResult;
          break;
        }
      }
    }
    if (!result.ok) {
      return paymentRequired(
        req,
        opts.price,
        opts.description,
        feePayer,
        facilitatorFailureReason(result.body, result.status),
      );
    }
  } catch (e) {
    console.error("x402 verify unavailable", e instanceof Error ? e.message : "error");
    return apiError(502, "verification_unavailable", "Verification unavailable");
  }

  const res = await handler();
  if (!res.ok) return res;

  try {
    const auth = await payaiAuthHeaders();
    const sr = await fetch(`${FACILITATOR}/settle`, {
      method: "POST",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify(facilitatorRequest(reqs)),
    });
    const settlement = await readFacilitatorBody(sr);
    logFacilitator("settle", sr.status, settlement);
    if (!settlementSucceeded(sr.ok, settlement)) {
      return paymentRequired(
        req,
        opts.price,
        opts.description,
        feePayer,
        facilitatorFailureReason(settlement, sr.status),
      );
    }
    await writeGstLedger({
      req,
      price: opts.price,
      description: opts.description,
      settlement,
      payload,
      network: reqs.network,
      asset: reqs.asset,
      symbol: symbolForMint(reqs.asset, feePayer),
      scheme: "exact",
    });
    const settlementRec =
      settlement && typeof settlement === "object"
        ? (settlement as Record<string, unknown>)
        : {};
    const receipt = buildReceipt(settlementRec, reqs);
    const encoded = b64encode(settlementRec);
    res.headers.set("PAYMENT-RESPONSE", encoded);
    res.headers.set("X-PAYMENT-RESPONSE", encoded);
    if (receipt.signature) {
      res.headers.set("X-Milypay-Tx", receipt.signature);
      res.headers.set("X-Milypay-Explorer", receipt.explorerUrl || "");
    }
    try {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const body = await res.clone().json();
        if (body && typeof body === "object" && !Array.isArray(body)) {
          return NextResponse.json(
            { ...(body as object), $receipt: receipt },
            { status: res.status, headers: res.headers },
          );
        }
      }
    } catch {
      /* leave original body */
    }
  } catch (e) {
    console.error("x402 settle failed", e instanceof Error ? e.message : "error");
    return apiError(502, "verification_unavailable", "Settlement unavailable");
  }

  return res;
}

async function ringGate(
  req: Request,
  opts: GateOptions,
  payload: Parameters<typeof ringVerify>[0],
  feePayer: string,
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const resource = bazaarResourceUrl(req);
  const v = await ringVerify(payload, opts.price, resource, req.method || "GET");
  if (!v.ok) {
    if (v.retryable) {
      return NextResponse.json(
        {
          error: v.message,
          code: v.code,
          rail: "helius-rings",
          retryable: true,
          retryAfterSeconds: 2,
          brand: "Milypay",
          docs: "https://milypay.xyz/docs/ring",
        },
        { status: 409, headers: { "retry-after": "2", "X-Milypay-Rail": "helius-rings; beta" } },
      );
    }
    return paymentRequired(req, opts.price, opts.description, feePayer, `${v.code}: ${v.message}`);
  }
  const txSignature = payload.payload.txSignature;
  let res: NextResponse;
  try {
    res = await handler();
  } catch (e) {
    await ringMark(txSignature, false);
    throw e;
  }
  if (!res.ok) {
    // Not served: keep the payment claimable for a retry inside the window.
    await ringMark(txSignature, false);
    return res;
  }
  await ringMark(txSignature, true);
  const receipt = {
    signature: txSignature,
    explorerUrl: `https://solscan.io/tx/${txSignature}`,
    network: payload.accepted.network,
    asset: payload.accepted.asset,
    amount: v.amount,
    payTo: process.env.RING_PAY_TO || payload.accepted.payTo,
    payer: payload.payload.payer,
    rail: "helius-rings",
    label: "beta",
    privacy: "confidential, not anonymous",
    retry: v.retry,
    brand: "Milypay" as const,
  };
  const settlement = {
    success: true,
    scheme: "private-exact",
    rail: "helius-rings",
    transaction: txSignature,
    network: payload.accepted.network,
    payer: payload.payload.payer,
  };
  const encoded = b64encode(settlement);
  res.headers.set("PAYMENT-RESPONSE", encoded);
  res.headers.set("X-PAYMENT-RESPONSE", encoded);
  res.headers.set("X-Milypay-Tx", txSignature);
  res.headers.set("X-Milypay-Explorer", receipt.explorerUrl);
  res.headers.set("X-Milypay-Rail", "helius-rings; beta");
  await writeGstLedger({
    req,
    price: opts.price,
    description: opts.description,
    settlement,
    payload,
    network: payload.accepted.network,
    asset: payload.accepted.asset,
    symbol: symbolForMint(payload.accepted.asset, feePayer),
    scheme: "private-exact",
  });
  try {
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const body = await res.clone().json();
      if (body && typeof body === "object" && !Array.isArray(body)) {
        return NextResponse.json({ ...(body as object), $receipt: receipt }, { status: res.status, headers: res.headers });
      }
    }
  } catch {
    /* leave original body */
  }
  return res;
}

function payOnArc(network: string): boolean {
  if (!arcEnabled()) return false;
  if (isArcNetwork(network)) return true;
  return network === arcNetwork() && network.startsWith("eip155:5042");
}

async function settleOnArc(
  req: Request,
  opts: GateOptions,
  payload: unknown,
  reqs: PaymentRequirements,
  feePayer: string,
  version: 1 | 2,
  resource: { url: string; description: string; mimeType: string },
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const auth = arcSettlementAuth();
  if (!auth) {
    return paymentRequired(req, opts.price, opts.description, feePayer, "Arc USDC settlement is not configured");
  }
  const json = JSON.stringify(
    withPaymentIdentifier(
      prepareFacilitatorRequest({
        version,
        payload,
        requirements: reqs,
        resource,
      }),
    ),
  );
  const ctx = {
    facilitatorUrl: arcFacilitatorUrl(),
    network: reqs.network,
    payTo: auth.payTo,
    sellerKey: auth.sellerKey,
    apiKey: auth.apiKey,
  };
  try {
    const verified = await circleVerify(ctx, json);
    if (!verified.ok) {
      logFacilitator("verify", verified.status, verified.body);
      return paymentRequired(
        req,
        opts.price,
        opts.description,
        feePayer,
        facilitatorFailureReason(verified.body, verified.status),
      );
    }
    logFacilitator("verify", 200, verified.body);
  } catch (e) {
    console.error("x402 arc verify unavailable", e instanceof Error ? e.message : "error");
    return apiError(502, "verification_unavailable", "Verification unavailable");
  }

  const res = await handler();
  if (!res.ok) return res;

  try {
    const settled = await circleSettle(ctx, json);
    if (!settled.ok) {
      logFacilitator("settle", settled.status, settled.body);
      if (settled.stage === "status") {
        return apiError(
          502,
          "verification_unavailable",
          "Arc settlement is still pending. Retry the same PAYMENT-SIGNATURE and do not sign a new authorization.",
          { reason: "settlement_pending" },
        );
      }
      return paymentRequired(
        req,
        opts.price,
        opts.description,
        feePayer,
        facilitatorFailureReason(settled.body, settled.status),
      );
    }
    logFacilitator("settle", 200, settled.settlement);
    await writeGstLedger({
      req,
      price: opts.price,
      description: opts.description,
      settlement: settled.settlement,
      payload,
      network: reqs.network,
      asset: reqs.asset,
      symbol: symbolForMint(reqs.asset, feePayer),
      scheme: "exact",
    });
    const receipt = buildReceipt(settled.settlement, reqs);
    const encoded = b64encode(settled.settlement);
    res.headers.set("PAYMENT-RESPONSE", encoded);
    res.headers.set("X-PAYMENT-RESPONSE", encoded);
    if (receipt.signature) {
      res.headers.set("X-Milypay-Tx", receipt.signature);
      res.headers.set("X-Milypay-Explorer", receipt.explorerUrl || "");
    }
    try {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const body = await res.clone().json();
        if (body && typeof body === "object" && !Array.isArray(body)) {
          return NextResponse.json(
            { ...(body as object), $receipt: receipt },
            { status: res.status, headers: res.headers },
          );
        }
      }
    } catch {
      /* leave original body */
    }
  } catch (e) {
    console.error("x402 arc settle failed", e instanceof Error ? e.message : "error");
    return apiError(502, "verification_unavailable", "Settlement unavailable");
  }

  return res;
}

function symbolForMint(mint: string, feePayer: string): string {
  const hit = acceptedAssets(feePayer).find((asset) => assetsMatch(asset.mint, mint));
  return hit?.symbol || "UNKNOWN";
}

async function writeGstLedger(args: {
  req: Request;
  price: string;
  description: string;
  settlement: unknown;
  payload: unknown;
  network: string;
  asset: string;
  symbol: string;
  scheme: "exact" | "private-exact";
}): Promise<void> {
  const txHash = settlementTxHash(args.settlement);
  if (!txHash) {
    console.error("gst ledger skipped: settlement has no transaction hash");
    return;
  }
  const pathname = new URL(args.req.url).pathname;
  const service = pathname.replace(/^\/api(?=\/)/, "") || pathname;
  await recordX402Payment({
    txHash,
    payer: settlementPayer(args.settlement, args.payload),
    settledAt: settlementTime(args.settlement, new Date()),
    network: args.network,
    scheme: args.scheme,
    sourceAsset: args.asset,
    sourceSymbol: args.symbol,
    sourceAmount: args.price,
    service,
    description: args.description,
    resourceUrl: bazaarResourceUrl(args.req),
  });
}

function buildReceipt(
  settlement: Record<string, unknown>,
  reqs: PaymentRequirements,
): {
  signature?: string;
  explorerUrl?: string;
  /** @deprecated alias — same as explorerUrl */
  solNewUrl?: string;
  network: string;
  asset: string;
  amount: string;
  payTo: string;
  brand: "Milypay";
} {
  let sig: string | undefined;
  if (typeof settlement.transaction === "string") sig = settlement.transaction;
  else if (typeof settlement.signature === "string") sig = settlement.signature;
  else if (typeof settlement.txHash === "string") sig = settlement.txHash;
  else if (
    settlement.transaction &&
    typeof settlement.transaction === "object" &&
    typeof (settlement.transaction as { signature?: string }).signature === "string"
  ) {
    sig = (settlement.transaction as { signature: string }).signature;
  }
  const network = reqs.network || SOLANA_NETWORK;
  const explorerUrl = sig ? receiptExplorerUrl(network, sig) : undefined;
  return {
    signature: typeof sig === "string" ? sig : undefined,
    explorerUrl,
    solNewUrl: explorerUrl,
    network,
    asset: reqs.asset,
    amount: reqs.amount,
    payTo: reqs.payTo,
    brand: "Milypay",
  };
}

/** Status helper for /api/status and /ops */
export function paymentRailsStatus() {
  return {
    x402Enabled: enabled(),
    solana: {
      network: SOLANA_NETWORK,
      payToConfigured: Boolean(process.env.PAY_TO_WALLET),
      assets: acceptedAssets(fallbackFeePayer(SOLANA_NETWORK, process.env.PAYAI_FEE_PAYER))
        .filter((a) => a.network === SOLANA_NETWORK)
        .map((a) => a.symbol),
    },
    base: {
      configured: baseEnabled(),
      network: baseNetwork(),
      payTo: basePayTo(),
      assets: baseEnabled() ? baseAssets().map((a) => a.symbol) : [],
    },
    arc: {
      configured: arcEnabled(),
      network: arcEnabled() ? arcNetwork() : ARC_TESTNET_CAIP2,
      payTo: arcEnabled() ? arcPayTo() : null,
      facilitator: arcEnabled() ? arcFacilitatorUrl() : null,
      assets: arcEnabled() ? arcAssets().map((a) => a.symbol) : [],
    },
    tempo: {
      configured: tempoEnabled(),
      network: tempoEnabled() ? tempoNetwork() : TEMPO_MAINNET_CAIP2,
      payTo: tempoEnabled() ? tempoPayTo() : null,
      x402Flag: process.env.TEMPO_X402 === "true",
      facilitatorSupportsTempo: false,
      preferredPath: "MPP (mppx)",
      mpp: mppStatus(),
    },
    ring: ringSummary(),
  };
}
