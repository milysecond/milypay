// Circle Facilitator Service client for Arc USDC `exact` payments.
//
// Keyless trial: each call carries Facilitator-Seller-Proof, an EIP-712
// signature by the payTo key. A Circle API key is sent as Authorization: Bearer
// when CIRCLE_API_KEY is set. Exact payments can use either. Docs:
// https://developers.circle.com/facilitator-service/quickstart
//
// The HTTP body is hashed exactly as sent. Verify and settle share one body so
// the payment-identifier stays stable across a retry of the same buyer signature.

import { keccak256, toBytes, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ARC_TESTNET_CHAIN_ID } from "./arc.ts";
import { verifySucceeded } from "./x402-protocol.ts";

const SELLER_DOMAIN_NAME = "Circle Facilitator Seller Request";
const SELLER_DOMAIN_VERSION = "1";

const SELLER_TYPES = {
  SellerRequest: [
    { name: "purpose", type: "string" },
    { name: "method", type: "string" },
    { name: "bodyHash", type: "bytes32" },
    { name: "network", type: "string" },
    { name: "payTo", type: "address" },
    { name: "nonce", type: "bytes32" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
  ],
} as const;

export type SellerProofPurpose = "verify" | "settle" | "status";

export type CircleFailure = {
  ok: false;
  status: number;
  body: unknown;
  stage: "verify" | "settle" | "status";
};

export type CircleSuccess = {
  ok: true;
  settlement: Record<string, unknown>;
};

export interface CircleCallContext {
  facilitatorUrl: string;
  network: string;
  payTo: Address;
  sellerKey: Hex | null;
  apiKey: string | null;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Override the random proof nonce. Tests only. */
  nonce?: () => Hex;
}

function chainIdFor(network: string): number {
  const match = /^eip155:(\d+)$/.exec(network);
  if (!match) return ARC_TESTNET_CHAIN_ID;
  return Number(match[1]);
}

function randomNonce(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let hex = "0x";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return hex as Hex;
}

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** Stable id derived from the buyer signature so a retry is not a second charge. */
export function paymentIdentifierFor(payload: unknown): string {
  const sig = buyerSignature(payload);
  const raw = (sig || randomNonce()).replace(/^0x/, "").replace(/[^A-Za-z0-9_-]/g, "");
  const id = `arc${raw}`.slice(0, 64);
  return id.length >= 16 ? id : `${id}0000000000000000`.slice(0, 16);
}

function buyerSignature(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const rec = payload as Record<string, unknown>;
  const inner = rec.payload;
  if (!inner || typeof inner !== "object") return null;
  const sig = (inner as Record<string, unknown>).signature;
  return typeof sig === "string" ? sig : null;
}

/**
 * Copy of the facilitator body with a payment-identifier extension.
 * The identifier is derived from the buyer signature when one is present.
 */
export function withPaymentIdentifier(requestBody: unknown): unknown {
  if (!requestBody || typeof requestBody !== "object") return requestBody;
  const root = requestBody as Record<string, unknown>;
  const payload = root.paymentPayload;
  if (!payload || typeof payload !== "object") return requestBody;
  const payment = payload as Record<string, unknown>;
  const existing =
    payment.extensions && typeof payment.extensions === "object"
      ? { ...(payment.extensions as Record<string, unknown>) }
      : {};
  if (!existing["payment-identifier"]) {
    existing["payment-identifier"] = {
      info: { required: true, id: paymentIdentifierFor(payment) },
    };
  }
  return {
    ...root,
    paymentPayload: { ...payment, extensions: existing },
  };
}

/** EIP-712 seller proof, base64url JSON envelope. `body` is the exact HTTP entity. */
export async function buildSellerProof(args: {
  purpose: SellerProofPurpose;
  method: string;
  body: string;
  network: string;
  payTo: Address;
  sellerKey: Hex;
  now?: number;
  nonce?: Hex;
}): Promise<string> {
  const account = privateKeyToAccount(args.sellerKey);
  const issuedAt = args.now ?? Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 300;
  const nonce = args.nonce ?? randomNonce();
  const signature = await account.signTypedData({
    domain: {
      name: SELLER_DOMAIN_NAME,
      version: SELLER_DOMAIN_VERSION,
      chainId: chainIdFor(args.network),
    },
    types: SELLER_TYPES,
    primaryType: "SellerRequest",
    message: {
      purpose: args.purpose,
      method: args.method.toUpperCase(),
      bodyHash: keccak256(toBytes(args.body)),
      network: args.network,
      payTo: args.payTo,
      nonce,
      issuedAt: BigInt(issuedAt),
      expiresAt: BigInt(expiresAt),
    },
  });
  const envelope = {
    version: 1,
    signature,
    network: args.network,
    payTo: args.payTo,
    nonce,
    issuedAt,
    expiresAt,
  };
  return base64url(JSON.stringify(envelope));
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text.slice(0, 500) };
  }
}

async function circleFetch(
  ctx: CircleCallContext,
  purpose: SellerProofPurpose,
  method: "GET" | "POST",
  url: string,
  body: string,
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (method === "POST") headers["content-type"] = "application/json";
  if (ctx.apiKey) headers.Authorization = `Bearer ${ctx.apiKey}`;
  if (ctx.sellerKey) {
    headers["Facilitator-Seller-Proof"] = await buildSellerProof({
      purpose,
      method,
      body,
      network: ctx.network,
      payTo: ctx.payTo,
      sellerKey: ctx.sellerKey,
      now: ctx.now ? Math.floor(ctx.now() / 1000) : undefined,
      nonce: ctx.nonce?.(),
    });
  }
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const res = await fetchImpl(url, {
    method,
    headers,
    body: method === "POST" ? body : undefined,
    signal: AbortSignal.timeout(method === "POST" && purpose === "settle" ? 45_000 : 20_000),
  });
  return { status: res.status, body: await readBody(res) };
}

function pendingPaymentId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const rec = body as Record<string, unknown>;
  if (rec.success !== false || rec.errorReason !== "settlement_pending") return null;
  const extensions = rec.extensions;
  if (!extensions || typeof extensions !== "object") return null;
  const status = (extensions as Record<string, unknown>)["settlement-status"];
  if (!status || typeof status !== "object") return null;
  const id = (status as Record<string, unknown>).paymentId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

function settlementFromStatus(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object") return null;
  const rec = body as Record<string, unknown>;
  if (rec.status !== "completed") return null;
  if (typeof rec.transaction !== "string" || rec.transaction.length === 0) return null;
  return {
    success: true,
    transaction: rec.transaction,
    payer: rec.payer,
    network: rec.network,
    amount: rec.amount,
    paymentId: rec.paymentId,
  };
}

const sleepDefault = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** POST /verify. Does not submit the transfer. */
export async function circleVerify(
  ctx: CircleCallContext,
  jsonBody: string,
): Promise<{ ok: true; body: unknown } | CircleFailure> {
  const url = `${ctx.facilitatorUrl.replace(/\/$/, "")}/verify`;
  const res = await circleFetch(ctx, "verify", "POST", url, jsonBody);
  if (!verifySucceeded(res.status >= 200 && res.status < 300, res.body)) {
    return { ok: false, status: res.status, body: res.body, stage: "verify" };
  }
  return { ok: true, body: res.body };
}

/**
 * POST /settle, then poll /status when Circle returns settlement_pending.
 * Arc finality is instant, so a completed hash usually comes back on /settle.
 */
export async function circleSettle(
  ctx: CircleCallContext,
  jsonBody: string,
): Promise<CircleSuccess | CircleFailure> {
  const base = ctx.facilitatorUrl.replace(/\/$/, "");
  const res = await circleFetch(ctx, "settle", "POST", `${base}/settle`, jsonBody);
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, status: res.status, body: res.body, stage: "settle" };
  }
  const settled = res.body;
  if (settled && typeof settled === "object" && (settled as { success?: unknown }).success === true) {
    const tx = (settled as { transaction?: unknown }).transaction;
    if (typeof tx === "string" && tx.length > 0) {
      return { ok: true, settlement: settled as Record<string, unknown> };
    }
  }
  const paymentId = pendingPaymentId(settled);
  if (!paymentId) {
    return { ok: false, status: res.status, body: settled, stage: "settle" };
  }
  const pause = ctx.sleep ?? sleepDefault;
  for (let i = 0; i < 6; i++) {
    await pause(2_000);
    const status = await circleFetch(ctx, "status", "GET", `${base}/status/${encodeURIComponent(paymentId)}`, "");
    const done = settlementFromStatus(status.body);
    if (done) return { ok: true, settlement: done };
    if (status.body && typeof status.body === "object" && (status.body as { status?: unknown }).status === "failed") {
      return { ok: false, status: status.status, body: status.body, stage: "status" };
    }
  }
  return { ok: false, status: res.status, body: settled, stage: "status" };
}
