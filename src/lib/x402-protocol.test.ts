import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  BASE_AUDM,
  BASE_MAINNET_CAIP2,
  BASE_USDC,
  baseAssets,
  baseEnabled,
  baseExplorerTx,
  baseNeedsPermit2Sponsoring,
  basePayTo,
  eip2612GasSponsoringExtension,
} from "./base.ts";
import { advertisedRails, siteAdvertisedRails, SITE_SETTLEMENT_ENV } from "./settlement-rails.ts";
import {
  PAYAI_DEVNET_FEE_PAYER_FALLBACK,
  PAYAI_MAINNET_FEE_PAYER_FALLBACK,
  SOLANA_DEVNET_CAIP,
  SOLANA_MAINNET_CAIP,
  assetsMatch,
  canonicalBase,
  facilitatorFailureReason,
  fallbackFeePayer,
  networkForVersion,
  networksMatch,
  paymentVersion,
  prepareFacilitatorRequest,
  readPaymentHeader,
  receiptExplorerUrl,
  resetFeePayerCacheForTests,
  resolveFeePayer,
  sanitizeForLog,
  selectFeePayer,
  settlementSucceeded,
  toAtomic,
  verifySucceeded,
  type PaymentRequirements,
  type SupportedKind,
} from "./x402-protocol.ts";

const MAINNET = PAYAI_MAINNET_FEE_PAYER_FALLBACK;
const DEVNET = PAYAI_DEVNET_FEE_PAYER_FALLBACK;

/** Trimmed from facilitator.payai.network/supported on 2026-11-13. */
const SUPPORTED: SupportedKind[] = [
  {
    x402Version: 1,
    scheme: "exact",
    network: "solana",
    extra: { feePayer: MAINNET },
  },
  {
    x402Version: 1,
    scheme: "exact",
    network: "solana-devnet",
    extra: { feePayer: DEVNET },
  },
  {
    x402Version: 2,
    scheme: "exact",
    network: SOLANA_MAINNET_CAIP,
    extra: { feePayer: MAINNET },
  },
  {
    x402Version: 2,
    scheme: "batch-settlement",
    network: SOLANA_MAINNET_CAIP,
    extra: { feePayer: "BatchPayerNotUsedForExact111111111111111" },
  },
  {
    x402Version: 2,
    scheme: "exact",
    network: SOLANA_DEVNET_CAIP,
    extra: { feePayer: DEVNET },
  },
];

const REQS: PaymentRequirements = {
  scheme: "exact",
  network: SOLANA_MAINNET_CAIP,
  amount: "2000",
  asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  payTo: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
  maxTimeoutSeconds: 60,
  extra: { feePayer: DEVNET },
};

afterEach(() => {
  resetFeePayerCacheForTests();
});

describe("selectFeePayer", () => {
  it("uses the v2 exact mainnet payer, not the devnet or batch payer", () => {
    assert.equal(selectFeePayer(SUPPORTED, SOLANA_MAINNET_CAIP), MAINNET);
    assert.equal(selectFeePayer(SUPPORTED, SOLANA_DEVNET_CAIP), DEVNET);
    assert.equal(selectFeePayer(SUPPORTED, "solana"), MAINNET);
    assert.equal(selectFeePayer(SUPPORTED, "solana-devnet"), DEVNET);
  });

  it("falls back to the v1 kind when v2 exact is missing", () => {
    const kinds = SUPPORTED.filter(
      (k) => !(k.x402Version === 2 && k.scheme === "exact" && k.network === SOLANA_MAINNET_CAIP),
    );
    assert.equal(selectFeePayer(kinds, SOLANA_MAINNET_CAIP), MAINNET);
  });

  it("returns null when the network is absent", () => {
    assert.equal(selectFeePayer(SUPPORTED, "eip155:8453"), null);
  });
});

describe("fallbackFeePayer", () => {
  it("prefers the env override, otherwise the public payer for that chain", () => {
    assert.equal(fallbackFeePayer(SOLANA_MAINNET_CAIP), MAINNET);
    assert.equal(fallbackFeePayer(SOLANA_DEVNET_CAIP), DEVNET);
    assert.equal(fallbackFeePayer(SOLANA_MAINNET_CAIP, "EnvPayer111"), "EnvPayer111");
    assert.notEqual(fallbackFeePayer(SOLANA_MAINNET_CAIP), DEVNET);
  });
});

describe("resolveFeePayer", () => {
  function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
    const calls: Array<{ url: string; auth: string | null }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, auth: headers.get("authorization") });
      return handler(url, init);
    };
    return { fetchImpl, calls };
  }

  it("reads /supported and does not refetch inside the ttl", async () => {
    let hits = 0;
    const { fetchImpl } = mockFetch(async () => {
      hits += 1;
      return new Response(JSON.stringify({ kinds: SUPPORTED }), { status: 200 });
    });
    const deps = {
      facilitator: "https://facilitator.payai.network",
      fetchImpl,
      now: () => 1_000,
      envFallback: DEVNET,
      ttlMs: 60_000,
    };
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    assert.equal(hits, 1);
  });

  it("refetches after the ttl and keeps the previous payer if the refresh fails", async () => {
    let now = 0;
    let hits = 0;
    const { fetchImpl } = mockFetch(async () => {
      hits += 1;
      if (hits === 1) {
        return new Response(JSON.stringify({ kinds: SUPPORTED }), { status: 200 });
      }
      return new Response("nope", { status: 503 });
    });
    const deps = {
      facilitator: "https://facilitator.example",
      fetchImpl,
      now: () => now,
      envFallback: "StaleEnvPayer",
      ttlMs: 1_000,
    };
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    now = 5_000;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    assert.equal(hits, 2);
  });

  it("uses PAYAI_FEE_PAYER then the mainnet builtin when /supported fails", async () => {
    const { fetchImpl } = mockFetch(async () => new Response("", { status: 500 }));
    assert.equal(
      await resolveFeePayer(SOLANA_MAINNET_CAIP, {
        facilitator: "https://facilitator.example",
        fetchImpl,
        envFallback: "EnvOnly",
      }),
      "EnvOnly",
    );
    resetFeePayerCacheForTests();
    assert.equal(
      await resolveFeePayer(SOLANA_MAINNET_CAIP, {
        facilitator: "https://facilitator.example",
        fetchImpl,
      }),
      MAINNET,
    );
  });

  it("still reads the public payer when signing the merchant token throws", async () => {
    const { fetchImpl, calls } = mockFetch(async () => {
      return new Response(JSON.stringify({ kinds: SUPPORTED }), { status: 200 });
    });
    const payer = await resolveFeePayer(SOLANA_MAINNET_CAIP, {
      facilitator: "https://facilitator.example",
      fetchImpl,
      authHeaders: async () => {
        throw new Error("bad pkcs8");
      },
    });
    assert.equal(payer, MAINNET);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.auth, null);
  });

  it("retries without auth when the merchant token is rejected", async () => {
    const { fetchImpl, calls } = mockFetch(async (_url, init) => {
      const auth = new Headers(init?.headers).get("authorization");
      if (auth) return new Response("no", { status: 401 });
      return new Response(JSON.stringify({ kinds: SUPPORTED }), { status: 200 });
    });
    const payer = await resolveFeePayer(SOLANA_MAINNET_CAIP, {
      facilitator: "https://facilitator.example/",
      fetchImpl,
      authHeaders: async () => ({ Authorization: "Bearer secret-jwt" }),
    });
    assert.equal(payer, MAINNET);
    assert.equal(calls.length, 2);
    assert.equal(calls[0]?.auth, "Bearer secret-jwt");
    assert.equal(calls[1]?.auth, null);
    assert.equal(calls[0]?.url, "https://facilitator.example/supported");
  });
});

describe("payment header and version", () => {
  it("accepts X-PAYMENT and prefers PAYMENT-SIGNATURE", () => {
    const both = new Headers({
      "PAYMENT-SIGNATURE": "v2",
      "X-PAYMENT": "v1",
    });
    assert.deepEqual(readPaymentHeader(both), { raw: "v2", via: "PAYMENT-SIGNATURE" });
    const legacy = new Headers({ "x-payment": "legacy" });
    assert.deepEqual(readPaymentHeader(legacy), { raw: "legacy", via: "X-PAYMENT" });
    assert.equal(readPaymentHeader(new Headers()), null);
  });

  it("detects v1 and v2 payloads", () => {
    assert.equal(
      paymentVersion({ x402Version: 1, scheme: "exact", network: "solana", payload: {} }),
      1,
    );
    assert.equal(paymentVersion({ x402Version: 2, accepted: { scheme: "exact" }, payload: {} }), 2);
    assert.equal(paymentVersion({ scheme: "exact", network: "solana", payload: {} }), 1);
  });
});

describe("prepareFacilitatorRequest", () => {
  it("sends v2 amount and the current fee payer, not the stale one on the requirement", () => {
    const body = prepareFacilitatorRequest({
      version: 2,
      payload: { x402Version: 2 },
      requirements: REQS,
      resource: { url: "https://api.milypay.xyz/au-business/abn/1", description: "ABN" },
      feePayer: MAINNET,
    });
    assert.equal(body.x402Version, 2);
    assert.equal(body.paymentRequirements.amount, "2000");
    assert.equal(body.paymentRequirements.network, SOLANA_MAINNET_CAIP);
    assert.equal(
      (body.paymentRequirements.extra as { feePayer: string }).feePayer,
      MAINNET,
    );
    assert.equal("maxAmountRequired" in body.paymentRequirements, false);
  });

  it("shapes v1 requirements with maxAmountRequired and the v1 network name", () => {
    const body = prepareFacilitatorRequest({
      version: 1,
      payload: { x402Version: 1, scheme: "exact", network: "solana" },
      requirements: REQS,
      resource: {
        url: "https://api.milypay.xyz/au-business/abn/1",
        description: "ABN lookup",
        mimeType: "application/json",
      },
      feePayer: MAINNET,
    });
    assert.equal(body.x402Version, 1);
    assert.equal(body.paymentRequirements.maxAmountRequired, "2000");
    assert.equal(body.paymentRequirements.network, "solana");
    assert.equal(body.paymentRequirements.resource, "https://api.milypay.xyz/au-business/abn/1");
    assert.equal(body.paymentRequirements.description, "ABN lookup");
    assert.equal("amount" in body.paymentRequirements, false);
    assert.equal(
      (body.paymentRequirements.extra as { feePayer: string }).feePayer,
      MAINNET,
    );
  });
});

describe("facilitator results", () => {
  it("surfaces invalidReason from an HTTP 200 verify failure", () => {
    const body = {
      isValid: false,
      invalidReason: "invalid_exact_svm_payload_transaction_could_not_be_decoded",
      payer: "",
    };
    assert.equal(verifySucceeded(true, body), false);
    assert.equal(
      facilitatorFailureReason(body, 200),
      "invalid_exact_svm_payload_transaction_could_not_be_decoded",
    );
    assert.equal(
      facilitatorFailureReason(
        { success: false, errorReason: "insufficient_funds", errorMessage: "payer balance" },
        200,
      ),
      "insufficient_funds: payer balance",
    );
  });

  it("treats explicit settle failure as unpaid even when HTTP is 200", () => {
    assert.equal(settlementSucceeded(true, { success: false, errorReason: "invalid_payload", transaction: "" }), false);
    assert.equal(settlementSucceeded(true, { success: true, transaction: "sig", network: "solana" }), true);
    assert.equal(settlementSucceeded(true, { transaction: "sig" }), true);
    assert.equal(networksMatch("solana", SOLANA_MAINNET_CAIP), true);
    assert.equal(networksMatch("solana", SOLANA_DEVNET_CAIP), false);
  });

  it("redacts secret-like keys before logging", () => {
    const clean = sanitizeForLog({
      invalidReason: "invalid_payload",
      authorization: "Bearer secret",
      nested: { apiKey: "k", payer: "addr" },
    }) as { authorization: string; nested: { apiKey: string; payer: string } };
    assert.equal(clean.authorization, "[redacted]");
    assert.equal(clean.nested.apiKey, "[redacted]");
    assert.equal(clean.nested.payer, "addr");
  });
});

const BASE_PAY = "0xCf7a926337018317F782916e82CAC1139d0dc3B5";

describe("Base (eip155:8453) rail", () => {
  it("converts prices to atomic units at 6, 9 and 18 decimals", () => {
    assert.equal(toAtomic("0.002", 6), "2000");
    assert.equal(toAtomic("0.002", 9), "2000000");
    assert.equal(toAtomic("0.002", 18), "2000000000000000");
    assert.equal(toAtomic("12.00", 18), "12000000000000000000");
    assert.equal(toAtomic("1", 18), "1000000000000000000");
    assert.equal(toAtomic("0.000000000000000001", 18), "1");
    // extra precision beyond the token's decimals is truncated, never rounded up
    assert.equal(toAtomic("0.0000001", 6), "0");
  });

  it("is off unless BASE_PAY_TO is a valid 0x address", () => {
    assert.equal(baseEnabled({}), false);
    assert.equal(baseEnabled({ BASE_PAY_TO: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA" }), false);
    assert.equal(baseEnabled({ BASE_PAY_TO: "0x1234" }), false);
    assert.equal(basePayTo({ BASE_PAY_TO: ` ${BASE_PAY} ` }), BASE_PAY);
  });

  it("advertises USDC (EIP-3009) and AUDM (Permit2, 18 decimals) with EIP-712 extras", () => {
    const assets = baseAssets({ BASE_PAY_TO: BASE_PAY });
    assert.deepEqual(
      assets.map((a) => a.symbol),
      ["USDC", "AUDM"],
    );
    const [usdc, audm] = assets;
    assert.equal(usdc!.address, BASE_USDC);
    assert.equal(usdc!.decimals, 6);
    assert.deepEqual(usdc!.extra, { name: "USD Coin", version: "2" });
    assert.equal(audm!.address, BASE_AUDM);
    assert.equal(audm!.decimals, 18);
    assert.deepEqual(audm!.extra, { name: "Macropod", version: "1", assetTransferMethod: "permit2" });
  });

  it("lets env disable or override a Base token", () => {
    assert.deepEqual(
      baseAssets({ BASE_AUDM: "" }).map((a) => a.symbol),
      ["USDC"],
    );
    assert.deepEqual(baseAssets({ BASE_USDC: "not-an-address" }).map((a) => a.symbol), ["AUDM"]);
  });

  it("aliases v1 'base' to eip155:8453 and back", () => {
    assert.equal(canonicalBase("base"), "mainnet");
    assert.equal(canonicalBase(BASE_MAINNET_CAIP2), "mainnet");
    assert.equal(canonicalBase("eip155:84532"), "sepolia");
    assert.equal(canonicalBase("eip155:4217"), null);
    assert.equal(networksMatch("base", BASE_MAINNET_CAIP2), true);
    assert.equal(networksMatch("base-sepolia", BASE_MAINNET_CAIP2), false);
    assert.equal(networksMatch("base", SOLANA_MAINNET_CAIP), false);
    assert.equal(networkForVersion(BASE_MAINNET_CAIP2, 1), "base");
    assert.equal(networkForVersion("base", 2), BASE_MAINNET_CAIP2);
    assert.equal(networkForVersion("eip155:4217", 1), "eip155:4217");
  });

  it("matches EVM assets case-insensitively but Solana mints exactly", () => {
    assert.equal(assetsMatch(BASE_USDC, BASE_USDC.toLowerCase()), true);
    assert.equal(assetsMatch(BASE_USDC, BASE_AUDM), false);
    assert.equal(
      assetsMatch("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "epjfwdd5aufqssqem2qn1xzybapc8g4wegGkZwyTDt1v"),
      false,
    );
  });

  it("does not attach a Solana fee payer to Base requirements and keeps EVM extras", () => {
    const requirements: PaymentRequirements = {
      scheme: "exact",
      network: BASE_MAINNET_CAIP2,
      amount: toAtomic("0.002", 18),
      asset: BASE_AUDM,
      payTo: BASE_PAY,
      maxTimeoutSeconds: 60,
      extra: { name: "Macropod", version: "1", assetTransferMethod: "permit2" },
    };
    const v2 = prepareFacilitatorRequest({
      version: 2,
      payload: { x402Version: 2 },
      requirements,
      resource: { url: "https://api.milypay.xyz/au-bsb/062000", description: "BSB" },
      feePayer: MAINNET,
    });
    assert.equal(v2.paymentRequirements.network, BASE_MAINNET_CAIP2);
    assert.equal(v2.paymentRequirements.amount, "2000000000000000");
    assert.deepEqual(v2.paymentRequirements.extra, {
      name: "Macropod",
      version: "1",
      assetTransferMethod: "permit2",
    });
    const v1 = prepareFacilitatorRequest({
      version: 1,
      payload: { x402Version: 1, scheme: "exact", network: "base" },
      requirements,
      resource: { url: "https://api.milypay.xyz/au-bsb/062000", description: "BSB" },
    });
    assert.equal(v1.paymentRequirements.network, "base");
    assert.equal(v1.paymentRequirements.maxAmountRequired, "2000000000000000");
  });

  it("links Base receipts to Basescan, Tempo to Tempo, Solana to sol.new", () => {
    const hash = "0x" + "ab".repeat(32);
    assert.equal(receiptExplorerUrl(BASE_MAINNET_CAIP2, hash), `https://basescan.org/tx/${hash}`);
    assert.equal(receiptExplorerUrl("base", hash), `https://basescan.org/tx/${hash}`);
    assert.equal(receiptExplorerUrl("eip155:84532", hash), `https://sepolia.basescan.org/tx/${hash}`);
    assert.equal(receiptExplorerUrl("eip155:4217", hash), `https://explore.tempo.xyz/tx/${hash}`);
    assert.equal(
      receiptExplorerUrl("eip155:5042002", hash),
      `https://explorer.testnet.arc.io/tx/${hash}`,
    );
    assert.equal(receiptExplorerUrl("eip155:5042", hash), `https://explorer.arc.io/tx/${hash}`);
    assert.equal(receiptExplorerUrl(SOLANA_MAINNET_CAIP, "sig"), "https://sol.new/receipt/sig");
    assert.equal(baseExplorerTx(SOLANA_MAINNET_CAIP, "sig"), null);
  });

  it("declares eip2612GasSponsoring only when a Permit2 Base asset is live", () => {
    assert.equal(baseNeedsPermit2Sponsoring({}), false);
    assert.equal(baseNeedsPermit2Sponsoring({ BASE_PAY_TO: BASE_PAY }), true);
    assert.equal(baseNeedsPermit2Sponsoring({ BASE_PAY_TO: BASE_PAY, BASE_AUDM: "" }), false);
    const ext = eip2612GasSponsoringExtension() as {
      eip2612GasSponsoring: { info: { version: string }; schema: { required: string[] } };
    };
    assert.equal(ext.eip2612GasSponsoring.info.version, "1");
    assert.ok(ext.eip2612GasSponsoring.schema.required.includes("signature"));
  });

  it("finds no Solana-style fee payer for Base in /supported", () => {
    assert.equal(selectFeePayer(SUPPORTED, BASE_MAINNET_CAIP2), null);
  });
});

describe("advertised settlement rails", () => {
  it("lists Solana and Base only when their pay-to is configured", () => {
    assert.deepEqual(advertisedRails({}), []);
    const solOnly = advertisedRails({
      PAY_TO_WALLET: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
    });
    assert.deepEqual(solOnly.map((r) => r.id), ["solana"]);
    assert.deepEqual(solOnly[0]!.assets, ["USDC", "USDT", "AUDD", "AUDM", "dAUD"]);
    const both = advertisedRails({
      PAY_TO_WALLET: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
      BASE_PAY_TO: BASE_PAY,
    });
    assert.deepEqual(both.map((r) => r.id), ["solana", "base"]);
    assert.equal(both[1]!.network, "eip155:8453");
    assert.deepEqual(both[1]!.assets, ["USDC", "AUDM"]);
  });

  it("site rails use production wrangler pay-tos so the service table shows Base", () => {
    const rails = siteAdvertisedRails({});
    assert.equal(SITE_SETTLEMENT_ENV.BASE_PAY_TO, BASE_PAY);
    assert.deepEqual(rails.map((r) => r.label), ["Solana", "Base"]);
    assert.deepEqual(rails[1]!.assets, ["USDC", "AUDM"]);
  });

  it("keeps Arc off the production site list unless ARC_X402 is set", () => {
    assert.equal(siteAdvertisedRails({}).some((r) => r.id === "arc"), false);
    assert.equal(
      advertisedRails({
        PAY_TO_WALLET: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
        BASE_PAY_TO: BASE_PAY,
        ARC_X402: "true",
      }).some((r) => r.id === "arc"),
      false,
    );
  });
});
