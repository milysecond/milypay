import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  FEE_PAYER_RETRY_BACKOFF_MS,
  PAYAI_MAINNET_FEE_PAYER_FALLBACK,
  SOLANA_MAINNET_CAIP,
  clientAcceptedFeePayer,
  fallbackFeePayer,
  feePayerForVerification,
  isSolanaPubkey,
  resetFeePayerCacheForTests,
  resolveFeePayer,
  selectFeePayer,
  type SupportedKind,
} from "./x402-protocol.ts";

const MAINNET = PAYAI_MAINNET_FEE_PAYER_FALLBACK;
const ROTATED = "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA";
const SUPPORTED: SupportedKind[] = [
  { x402Version: 2, scheme: "exact", network: SOLANA_MAINNET_CAIP, extra: { feePayer: MAINNET } },
];

function counter(handler: (hit: number) => Response | Promise<Response>) {
  let hits = 0;
  const fetchImpl: typeof fetch = async () => {
    hits += 1;
    return handler(hits);
  };
  return { fetchImpl, hits: () => hits };
}

describe("fee payer reliability", () => {
  it("accepts only base58 32-byte Solana public keys", () => {
    assert.equal(isSolanaPubkey(MAINNET), true);
    assert.equal(isSolanaPubkey(` ${MAINNET} `), true);
    assert.equal(isSolanaPubkey(""), false);
    assert.equal(isSolanaPubkey("not-a-key"), false);
    assert.equal(isSolanaPubkey("0OIl" + MAINNET.slice(4)), false);
    assert.equal(isSolanaPubkey("0xCf7a926337018317F782916e82CAC1139d0dc3B5"), false);
    assert.equal(isSolanaPubkey(undefined), false);
  });

  it("skips malformed fee payers in /supported and ignores a malformed env override", () => {
    const kinds: SupportedKind[] = [
      { x402Version: 2, scheme: "exact", network: SOLANA_MAINNET_CAIP, extra: { feePayer: "garbage" } },
      { x402Version: 1, scheme: "exact", network: "solana", extra: { feePayer: MAINNET } },
    ];
    assert.equal(selectFeePayer(kinds, SOLANA_MAINNET_CAIP), MAINNET);
    assert.equal(
      selectFeePayer([null as unknown as SupportedKind, ...SUPPORTED], SOLANA_MAINNET_CAIP),
      MAINNET,
    );
    assert.equal(fallbackFeePayer(SOLANA_MAINNET_CAIP, "bad payer\n"), MAINNET);
    assert.equal(fallbackFeePayer(SOLANA_MAINNET_CAIP, ROTATED), ROTATED);
  });

  it("keeps the last good payer when /supported returns 200 without a usable Solana payer", async () => {
    resetFeePayerCacheForTests();
    let now = 0;
    const c = counter((hit) =>
      hit === 1
        ? new Response(JSON.stringify({ kinds: SUPPORTED }), { status: 200 })
        : new Response(JSON.stringify({ kinds: [] }), { status: 200 }),
    );
    const deps = { facilitator: "https://facilitator.example", fetchImpl: c.fetchImpl, now: () => now, ttlMs: 1_000 };
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    now = 5_000;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), MAINNET);
    assert.equal(c.hits(), 2);
    resetFeePayerCacheForTests();
  });

  it("backs off after a facilitator failure instead of timing out on every request", async () => {
    resetFeePayerCacheForTests();
    let now = 0;
    const c = counter((hit) =>
      hit === 1
        ? new Response(JSON.stringify({ kinds: [{ ...SUPPORTED[0], extra: { feePayer: ROTATED } }] }))
        : new Response("down", { status: 503 }),
    );
    const deps = { facilitator: "https://facilitator.example", fetchImpl: c.fetchImpl, now: () => now, ttlMs: 1_000 };
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), ROTATED);
    now = 2_000;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), ROTATED);
    assert.equal(c.hits(), 2);
    now = 3_000;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), ROTATED);
    now = 4_000;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), ROTATED);
    assert.equal(c.hits(), 2, "no refetch inside the backoff window");
    now = 2_000 + FEE_PAYER_RETRY_BACKOFF_MS;
    assert.equal(await resolveFeePayer(SOLANA_MAINNET_CAIP, deps), ROTATED);
    assert.equal(c.hits(), 3, "retries after the backoff window");
    resetFeePayerCacheForTests();
  });

  it("always resolves to a valid Solana public key", async () => {
    resetFeePayerCacheForTests();
    const c = counter(() => new Response("nope", { status: 500 }));
    const payer = await resolveFeePayer(SOLANA_MAINNET_CAIP, {
      facilitator: "https://facilitator.example",
      fetchImpl: c.fetchImpl,
      envFallback: "%%%",
    });
    assert.equal(isSolanaPubkey(payer), true);
    resetFeePayerCacheForTests();
  });

  it("verifies with the fee payer the client signed against", () => {
    const v2 = { x402Version: 2, accepted: { scheme: "exact", extra: { feePayer: ROTATED } }, payload: {} };
    assert.equal(clientAcceptedFeePayer(v2), ROTATED);
    assert.equal(feePayerForVerification(v2, MAINNET), ROTATED);
    const bad = { x402Version: 2, accepted: { extra: { feePayer: "nope" } } };
    assert.equal(feePayerForVerification(bad, MAINNET), MAINNET);
    const v1 = { x402Version: 1, scheme: "exact", network: "solana", payload: {} };
    assert.equal(feePayerForVerification(v1, MAINNET), MAINNET);
  });
});

describe("A2A / MCP discovery metadata", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

  it("publishes the agent card and server card from shared discovery metadata", () => {
    const discovery = read("./discovery.ts");
    assert.match(discovery, /protocolVersion: "0\.3\.0"/);
    assert.match(discovery, /x402Version: 2/);
    assert.match(discovery, /solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp/);
    assert.match(discovery, /PAYMENT-REQUIRED/);
    assert.match(discovery, /PAYMENT-SIGNATURE/);
    assert.match(discovery, /PAYMENT-RESPONSE/);
    assert.match(read("../app/api/agent-card/route.ts"), /agentCard\(\)/);
    assert.match(read("../app/api/mcp-server-card/route.ts"), /mcpServerCard\(\)/);
    const cfg = read("../../next.config.ts");
    assert.match(cfg, /\/\.well-known\/agent-card\.json/);
    assert.match(cfg, /\/\.well-known\/agent\.json/);
  });

  it("does not name upstream suppliers or facilitators in discovery metadata", () => {
    const banned = /payai|coinbase|cloudflare|asic|\basx\b|markit|macropod|g-naf|helius|moneygram|dye|globalx|infotrack|aemo|\babr\b/i;
    for (const p of ["./discovery.ts", "../app/api/agent-card/route.ts", "../app/api/mcp-server-card/route.ts"]) {
      const text = read(p).replace(/^\s*\/\/.*$/gm, "");
      assert.doesNotMatch(text, banned, p);
    }
  });

  it("lists the same hosted MCP tools as /api/mcp", () => {
    const route = read("../app/api/mcp/route.ts");
    const tools = route.slice(route.indexOf("const TOOLS: Tool[] = ["), route.indexOf("\n];"));
    const names = [...tools.matchAll(/^    name: "([^"]+)"/gm)].map((m) => m[1]);
    const discovery = read("./discovery.ts");
    const start = discovery.indexOf("HOSTED_MCP_TOOLS = [");
    const listed = [...discovery.slice(start, discovery.indexOf("]", start)).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(listed, names);
    assert.match(route, /xyz\.milypay\/x402/);
    assert.match(route, /MCP_SERVER_VERSION/);
    assert.doesNotMatch(route, /version: "0\.\d+\.\d+"/);
  });

  it("does not advertise upto, deposits, or prepaid balances", () => {
    assert.doesNotMatch(read("./discovery.ts"), /"upto"|escrow|prepaid credit available/i);
  });
});
