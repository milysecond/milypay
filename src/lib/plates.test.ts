import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LIVE_PLATE_STATES,
  PLATE_PRICE_ALL,
  PLATE_PRICE_SINGLE,
  checkAllStates,
  checkPlate,
  httpStatusFor,
  httpStatusForAll,
  isBotChallenge,
  memoryCache,
  normalizeCombination,
  parseVplates,
  parseWaQuickCheck,
  validatePlateRequest,
  waButtonUrl,
  type FetchLike,
  type PlateRuntime,
} from "./plates.ts";

const q = (s: string) => new URLSearchParams(s);

// Trimmed from the live DoT WA quick-check page / Wicket ajax responses (21 Nov 2026).
const WA_PAGE = `<html><script>Wicket.Ajax.ajax({"u":"./?0-1.0-layout-layout_body-content-textAndQuickCheckPanel-checkForm-button1&type=custom","m":"POST","c":"button1"});</script></html>`;
const WA_AVAILABLE = `<?xml version="1.0" encoding="UTF-8"?><ajax-response><component id="id5"><![CDATA[<span class="availableClass">Available</span>]]></component></ajax-response>`;
const WA_TAKEN = `<?xml version="1.0" encoding="UTF-8"?><ajax-response><component id="id5"><![CDATA[<span class="unavailableClass">Not Available</span>]]></component></ajax-response>`;
const CF_CHALLENGE = `<!DOCTYPE html><html><head><title>Just a moment...</title></head><body><script>window._cf_chl_opt={}</script></body></html>`;

function runtime(fetchImpl: FetchLike): PlateRuntime & { calls: string[] } {
  const calls: string[] = [];
  let t = Date.parse("2026-11-21T06:00:00Z");
  return {
    calls,
    fetch: (u, init) => {
      calls.push(`${init?.method || "GET"} ${u}`);
      return fetchImpl(u, init);
    },
    cache: memoryCache(100, () => t),
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    backoff: new Map(),
    lastCall: new Map(),
    env: {},
  };
}

function waFetch(result: string): FetchLike {
  return async (u, init) => {
    if (init?.method === "POST") return new Response(result, { status: 200, headers: { "content-type": "text/xml" } });
    if (u.endsWith("?type=custom")) {
      return new Response(null, {
        status: 302,
        headers: { location: "https://online.transport.wa.gov.au/webExternal/optionalplates/?0&type=custom", "set-cookie": "JSESSIONID=abc; Path=/" },
      });
    }
    return new Response(WA_PAGE, { status: 200, headers: { "content-type": "text/html" } });
  };
}

describe("validatePlateRequest (runs before the x402 gate)", () => {
  it("accepts ONESOL for VIC and defaults state/vehicle", () => {
    const r = validatePlateRequest(q("combination=onesol"));
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.combination, "ONESOL");
    assert.deepEqual(r.states, ["VIC"]);
    assert.equal(r.vehicleType, "car");
    assert.equal(r.multi, false);
  });

  it("normalises separators like 1·SOL and ONE SOL", () => {
    assert.equal(normalizeCombination("1·sol"), "1SOL");
    assert.equal(normalizeCombination(" one-sol "), "ONESOL");
  });

  it("400s bad combinations instead of charging", () => {
    for (const bad of ["", "A", "TOOLONG7", "AB$1"]) {
      const r = validatePlateRequest(q(`combination=${encodeURIComponent(bad)}&state=VIC`));
      assert.equal(r.ok, false, bad);
      if (!r.ok) assert.equal(r.status, 400, bad);
    }
  });

  it("applies vehicle rules (VIC motorcycle max 5)", () => {
    const r = validatePlateRequest(q("combination=ONESOL&state=VIC&vehicleType=motorcycle"));
    assert.equal(r.ok, false);
  });

  it("rejects numbers-only in WA", () => {
    const r = validatePlateRequest(q("combination=1234&state=WA"));
    assert.equal(r.ok, false);
  });

  it("400s unknown states and vehicle types", () => {
    const a = validatePlateRequest(q("combination=ONESOL&state=XX"));
    assert.equal(a.ok, false);
    if (!a.ok) assert.equal(a.status, 400);
    const b = validatePlateRequest(q("combination=ONESOL&vehicleType=boat"));
    assert.equal(b.ok, false);
  });

  it("501s states with no automatable checker, listing supported ones", () => {
    for (const s of ["NSW", "QLD", "SA", "TAS", "ACT", "NT"]) {
      const r = validatePlateRequest(q(`combination=ONESOL&state=${s}`));
      assert.equal(r.ok, false, s);
      if (r.ok) continue;
      assert.equal(r.status, 501, s);
      assert.equal(r.body.code, "state_not_supported");
      assert.deepEqual(r.body.supported, LIVE_PLATE_STATES);
    }
  });

  it("state=ALL is multi and accepts up to 7 chars", () => {
    const r = validatePlateRequest(q("combination=ONESOL7&state=all"));
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.multi, true);
      assert.equal(r.states.length, 8);
    }
  });

  it("prices match transit-style tiers", () => {
    assert.equal(PLATE_PRICE_SINGLE, "0.01");
    assert.equal(PLATE_PRICE_ALL, "0.05");
  });
});

describe("parsers", () => {
  it("reads the vplates JSON shape used by the npm package", () => {
    assert.deepEqual(parseVplates('{"success":true}', "application/json"), { status: "available", note: undefined });
    assert.deepEqual(parseVplates('{"success":false}', "application/json"), { status: "unavailable", note: undefined });
    assert.equal(parseVplates("<p>Sorry, this combination is not available</p>", "text/html")?.status, "unavailable");
    assert.equal(parseVplates("<p>Good news! ONESOL is available</p>", "text/html")?.status, "available");
    assert.equal(parseVplates("<html>nothing useful</html>", "text/html"), null);
  });

  it("reads WA quick-check verdicts", () => {
    assert.equal(parseWaQuickCheck(WA_AVAILABLE)?.status, "available");
    assert.equal(parseWaQuickCheck(WA_TAKEN)?.status, "unavailable");
    assert.equal(waButtonUrl(WA_PAGE), "./?0-1.0-layout-layout_body-content-textAndQuickCheckPanel-checkForm-button1&type=custom");
  });

  it("detects Cloudflare challenges", () => {
    assert.equal(isBotChallenge(403, new Headers({ "cf-mitigated": "challenge" }), ""), true);
    assert.equal(isBotChallenge(403, new Headers(), CF_CHALLENGE), true);
    assert.equal(isBotChallenge(200, new Headers(), '{"success":true}'), false);
  });
});

describe("checkPlate", () => {
  it("WA: session + quick check, then serves the cache", async () => {
    const rt = runtime(waFetch(WA_AVAILABLE));
    const a = await checkPlate("WA", "ONESOL", "car", rt);
    assert.equal(a.available, true);
    assert.equal(a.cached, false);
    assert.equal(a.status, "available");
    assert.ok(a.checkedAt);
    assert.equal(rt.calls.length, 3); // 302, page, POST
    assert.ok(rt.calls[2]!.startsWith("POST https://online.transport.wa.gov.au/webExternal/optionalplates/?0-1.0-"));
    const b = await checkPlate("WA", "ONESOL", "car", rt);
    assert.equal(b.cached, true);
    assert.equal(b.available, true);
    assert.equal(rt.calls.length, 3, "cache hit must not call upstream");
  });

  it("WA: taken plate is unavailable", async () => {
    const r = await checkPlate("WA", "1SOL", "car", runtime(waFetch(WA_TAKEN)));
    assert.equal(r.available, false);
    assert.equal(r.status, "unavailable");
  });

  it("VIC: parses vplates JSON and returns the required fields", async () => {
    const rt = runtime(async () => new Response('{"success":true}', { headers: { "content-type": "application/json" } }));
    const r = await checkPlate("VIC", "ONESOL", "car", rt);
    for (const k of ["combination", "state", "available", "source", "checkedAt", "cached"]) assert.ok(k in r, k);
    assert.equal(r.available, true);
    assert.match(r.source, /vplates\.com\.au/);
    assert.equal(httpStatusFor(r), 200);
  });

  it("VIC: a bot challenge is not retried, backs off, and maps to 502 (no settlement)", async () => {
    const rt = runtime(async () => new Response(CF_CHALLENGE, { status: 403, headers: { "cf-mitigated": "challenge" } }));
    const r = await checkPlate("VIC", "ONESOL", "car", rt);
    assert.equal(r.status, "error");
    assert.equal(r.error?.code, "upstream_blocked");
    assert.equal(rt.calls.length, 1, "no retry against a bot wall");
    assert.equal(httpStatusFor(r), 502);
    const again = await checkPlate("VIC", "ABC123", "car", rt);
    assert.equal(again.error?.code, "upstream_backoff");
    assert.equal(rt.calls.length, 1, "backoff short-circuits upstream");
    assert.equal(httpStatusFor(again), 503);
  });

  it("transient errors retry once", async () => {
    let n = 0;
    const rt = runtime(async () => {
      n++;
      return n === 1 ? new Response("oops", { status: 500 }) : new Response('{"success":false}', { headers: { "content-type": "application/json" } });
    });
    const r = await checkPlate("VIC", "ONESOL", "car", rt);
    assert.equal(r.status, "unavailable");
    assert.equal(n, 2);
  });

  it("VPLATES_CHECK_URL overrides the upstream", async () => {
    const rt = runtime(async () => new Response('{"available":false}', { headers: { "content-type": "application/json" } }));
    rt.env.VPLATES_CHECK_URL = "https://example.test/check?c={combination}&v={vehicleType}";
    const r = await checkPlate("VIC", "ONESOL", "car", rt);
    assert.equal(r.available, false);
    assert.equal(rt.calls[0], "GET https://example.test/check?c=ONESOL&v=car");
  });
});

describe("checkAllStates", () => {
  it("reports every state and succeeds when a live state answers", async () => {
    const rt = runtime(async (u, init) => {
      if (u.includes("vplates")) return new Response(CF_CHALLENGE, { status: 403, headers: { "cf-mitigated": "challenge" } });
      return waFetch(WA_AVAILABLE)(u, init);
    });
    const m = await checkAllStates("ONESOL", "car", rt);
    assert.equal(m.results.length, 8);
    assert.deepEqual(m.available, ["WA"]);
    assert.deepEqual(m.errors, ["VIC"]);
    assert.deepEqual(m.unsupported, ["NSW", "QLD", "SA", "TAS", "ACT", "NT"]);
    assert.equal(httpStatusForAll(m), 200);
  });

  it("502s (no settlement) when no live state answers", async () => {
    const rt = runtime(async () => new Response(CF_CHALLENGE, { status: 403, headers: { "cf-mitigated": "challenge" } }));
    const m = await checkAllStates("ONESOL", "car", rt);
    assert.equal(httpStatusForAll(m), 502);
  });
});
