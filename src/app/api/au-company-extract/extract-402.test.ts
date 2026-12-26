import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { GET as search } from "./search/route.ts";
import { GET as company } from "./company/[nni]/route.ts";
import { GET as business } from "./business/[nni]/route.ts";
import { POST as purchase } from "./purchase/route.ts";

const realFetch = globalThis.fetch;
let facilitatorCalls: string[] = [];

beforeEach(() => {
  process.env.X402_ENABLED = "true";
  process.env.PAY_TO_WALLET = "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA";
  facilitatorCalls = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    facilitatorCalls.push(String(input instanceof Request ? input.url : input));
    return new Response(JSON.stringify({}), { status: 500, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

function decodeChallenge(res: Response) {
  const h = res.headers.get("payment-required");
  assert.ok(h, "PAYMENT-REQUIRED header missing");
  return JSON.parse(Buffer.from(h!, "base64").toString("utf8")) as { x402Version?: number; accepts?: unknown[] };
}

const paid = (path: string, headers: Record<string, string> = {}, init: RequestInit = {}) =>
  new Request(`https://api.milypay.xyz${path}`, { ...init, headers: { host: "api.milypay.xyz", ...headers } });
const demo = (path: string, init: RequestInit = {}) =>
  new Request(`https://milypay.xyz/api${path}`, { ...init, headers: { host: "milypay.xyz" } });

const garbagePayment = { "payment-signature": Buffer.from("not json").toString("base64") };

describe("au-company-extract payment challenge ordering", () => {
  it("(a) unpaid paid-host search with no query returns 402 with PAYMENT-REQUIRED", async () => {
    const res = await search(paid("/au-company-extract/search"));
    assert.equal(res.status, 402);
    const challenge = decodeChallenge(res);
    assert.equal(challenge.x402Version, 2);
    assert.ok(Array.isArray(challenge.accepts) && challenge.accepts.length > 0);
  });

  it("unpaid paid-host search with a too-short name returns 402", async () => {
    const res = await search(paid("/au-company-extract/search?name=a"));
    assert.equal(res.status, 402);
    decodeChallenge(res);
  });

  it("(b) free demo host search with no query returns 400", async () => {
    const res = await search(demo("/au-company-extract/search"));
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("payment-required"), null);
  });

  it("(c) paid-host search with a payment header and no query returns 400 without settling", async () => {
    const res = await search(paid("/au-company-extract/search", garbagePayment));
    assert.equal(res.status, 400);
    assert.equal(facilitatorCalls.filter((u) => /settle/.test(u)).length, 0);
  });

  it("paid-host search with a valid payment header and no query returns 400 before verify/settle", async () => {
    const payload = Buffer.from(JSON.stringify({ x402Version: 2, accepted: {}, payload: {} })).toString("base64");
    const res = await search(paid("/au-company-extract/search", { "payment-signature": payload }));
    assert.equal(res.status, 400);
    assert.equal(facilitatorCalls.length, 0);
  });

  it("unpaid paid-host search with a valid name still returns 402", async () => {
    const res = await search(paid("/au-company-extract/search?name=milysec"));
    assert.equal(res.status, 402);
    decodeChallenge(res);
  });

  for (const [label, handler] of [["company", company], ["business", business]] as const) {
    it(`unpaid paid-host ${label} details with an invalid NNI returns 402`, async () => {
      const res = await handler(paid(`/au-company-extract/${label}/!!`), { params: Promise.resolve({ nni: "!!" }) });
      assert.equal(res.status, 402);
      decodeChallenge(res);
    });

    it(`demo host ${label} details with an invalid NNI returns 400`, async () => {
      const res = await handler(demo(`/au-company-extract/${label}/!!`), { params: Promise.resolve({ nni: "!!" }) });
      assert.equal(res.status, 400);
    });

    it(`paid ${label} details with a payment header and invalid NNI returns 400 without settling`, async () => {
      const res = await handler(paid(`/au-company-extract/${label}/!!`, garbagePayment), {
        params: Promise.resolve({ nni: "!!" }),
      });
      assert.equal(res.status, 400);
      assert.equal(facilitatorCalls.filter((u) => /settle/.test(u)).length, 0);
    });
  }

  it("unpaid purchase with an empty body returns 402", async () => {
    const res = await purchase(
      paid("/au-company-extract/purchase", { "content-type": "application/json" }, { method: "POST", body: "{}" }),
    );
    assert.equal(res.status, 402);
    decodeChallenge(res);
  });

  it("purchase with a payment header and an empty body returns 400 without settling", async () => {
    const res = await purchase(
      paid(
        "/au-company-extract/purchase",
        { "content-type": "application/json", ...garbagePayment },
        { method: "POST", body: "{}" },
      ),
    );
    assert.equal(res.status, 400);
    assert.equal(facilitatorCalls.filter((u) => /settle/.test(u)).length, 0);
  });
});
