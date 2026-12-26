import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  createSearch,
  fetchCertificate,
  normaliseHin,
  normaliseRegistrationNumber,
  normaliseVin,
  ppsrConfig,
  ppsrEnvFromRequest,
  runSearch,
  shapeResult,
  signSearchToken,
  upstreamPayload,
  validateOrganisationSearch,
  validateRegistrationLookup,
  validateSerialSearch,
  verifySearchToken,
  type FetchLike,
} from "./ppsr.ts";
import { PPSR_SEARCH_PRICE } from "./ppsr-price.ts";

const q = (s: string) => new URLSearchParams(s);

const ENV_KEYS = ["PPSR_API_URL", "PPSR_API_KEY", "PPSR_SANDBOX_API_URL", "PPSR_SANDBOX_API_KEY", "PPSR_SANDBOX", "PPSR_TOKEN_SECRET"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

function code(r: ReturnType<typeof validateOrganisationSearch>): string | null {
  return r.ok ? null : r.body.code;
}

describe("organisation grantor validation", () => {
  it("accepts valid ACN / ABN / ARBN / ARSN with spaces", () => {
    const acn = validateOrganisationSearch(q("acn=004%20028%20077"));
    assert.ok(acn.ok);
    assert.deepEqual(acn.value, { kind: "organisation", idType: "acn", number: "004028077" });
    const abn = validateOrganisationSearch(q("abn=49%20004%20028%20077"));
    assert.ok(abn.ok);
    assert.equal(abn.value.kind === "organisation" && abn.value.number, "49004028077");
    assert.ok(validateOrganisationSearch(q("arbn=004028077")).ok);
    assert.ok(validateOrganisationSearch(q("arsn=004028077")).ok);
    const typed = validateOrganisationSearch(q("type=acn&number=004028077"));
    assert.ok(typed.ok);
  });

  it("accepts a JSON body", () => {
    const r = validateOrganisationSearch(q(""), { abn: "51824753556" });
    assert.ok(r.ok);
  });

  it("rejects bad format and bad checksums", () => {
    assert.equal(code(validateOrganisationSearch(q("acn=12345"))), "invalid_acn");
    assert.equal(code(validateOrganisationSearch(q("acn=004028078"))), "invalid_acn_checksum");
    assert.equal(code(validateOrganisationSearch(q("abn=49004028078"))), "invalid_abn_checksum");
    assert.equal(code(validateOrganisationSearch(q("abn=123"))), "invalid_abn");
    assert.equal(code(validateOrganisationSearch(q("arbn=004028078"))), "invalid_arbn_checksum");
    assert.equal(code(validateOrganisationSearch(q("arsn=12345678"))), "invalid_arsn");
  });

  it("rejects missing, multiple and unknown identifiers", () => {
    assert.equal(code(validateOrganisationSearch(q(""))), "missing_identifier");
    assert.equal(code(validateOrganisationSearch(q("acn=004028077&abn=49004028077"))), "multiple_identifiers");
    assert.equal(code(validateOrganisationSearch(q("type=foo&number=004028077"))), "invalid_type");
  });

  it("refuses individual grantor searches", () => {
    assert.equal(code(validateOrganisationSearch(q("familyName=Smith&givenNames=John"))), "individual_search_not_supported");
    assert.equal(code(validateOrganisationSearch(q("type=individual&number=x"))), "individual_search_not_supported");
    assert.equal(code(validateOrganisationSearch(q(""), { familyName: "Smith", dateOfBirth: "1990-01-01" })), "individual_search_not_supported");
    assert.equal(code(validateSerialSearch(q("surname=Smith"))), "individual_search_not_supported");
  });
});

describe("serial-number validation", () => {
  it("accepts a 17-character VIN", () => {
    const r = validateSerialSearch(q("vin=6fpaaaJgswb123456"));
    assert.ok(r.ok);
    assert.deepEqual(r.value, { kind: "serial", serialType: "vin", serial: "6FPAAAJGSWB123456" });
  });

  it("rejects VINs of the wrong length or with I, O, Q", () => {
    assert.equal(normaliseVin("6FPAAAJGSWB12345"), null);
    assert.equal(normaliseVin("6FPAAAJGSWB1234567"), null);
    assert.equal(normaliseVin("6FPAAAJGSWB12345I"), null);
    assert.equal(normaliseVin("6FPAAAJGSWB12345O"), null);
    assert.equal(normaliseVin("6FPAAAJGSWB12345Q"), null);
    assert.equal(code(validateSerialSearch(q("vin=123"))), "invalid_vin");
  });

  it("accepts chassis, HIN and aircraft serials with a type", () => {
    const c = validateSerialSearch(q("serial=abc-12345&type=chassis"));
    assert.ok(c.ok);
    assert.deepEqual(c.value, { kind: "serial", serialType: "chassis", serial: "ABC-12345" });
    const h = validateSerialSearch(q("serial=AU-ABC12345D404&type=hin"));
    assert.ok(h.ok);
    assert.deepEqual(h.value, { kind: "serial", serialType: "hin", serial: "AUABC12345D404" });
    const a = validateSerialSearch(q(""), { serial: "172S1234", type: "aircraft" });
    assert.ok(a.ok);
    assert.equal(a.value.kind === "serial" && a.value.serialType, "aircraft");
    assert.ok(validateSerialSearch(q("chassis=XYZ999")).ok);
  });

  it("rejects missing type, bad HIN and bad serial", () => {
    assert.equal(code(validateSerialSearch(q("serial=ABC123"))), "missing_serial_type");
    assert.equal(code(validateSerialSearch(q("serial=ABC&type=hin"))), "invalid_hin");
    assert.equal(code(validateSerialSearch(q("serial=%3Cscript%3E&type=chassis"))), "invalid_serial");
    assert.equal(code(validateSerialSearch(q("serial=ABC&type=boat-engine"))), "invalid_serial_type");
    assert.equal(code(validateSerialSearch(q(""))), "missing_identifier");
    assert.equal(normaliseHin("SHORT"), null);
  });

  it("maps serial types to upstream payloads", () => {
    assert.deepEqual(upstreamPayload({ kind: "serial", serialType: "vin", serial: "6FPAAAJGSWB123456" }), { vin: "6FPAAAJGSWB123456" });
    assert.deepEqual(upstreamPayload({ kind: "serial", serialType: "hin", serial: "AUABC12345D404" }), {
      serialNumber: "AUABC12345D404",
      serialNumberType: "HIN",
    });
    assert.deepEqual(upstreamPayload({ kind: "serial", serialType: "aircraft", serial: "172S1234" }), {
      serialNumber: "172S1234",
      serialNumberType: "OfficialNumber",
    });
    assert.deepEqual(upstreamPayload({ kind: "organisation", idType: "arbn", number: "004028077" }), { arbn: "004028077" });
  });
});

describe("registration-number validation", () => {
  it("accepts 15 digits with spaces", () => {
    const r = validateRegistrationLookup(q("number=2019%200503%200000%20278"));
    assert.ok(r.ok);
    assert.deepEqual(r.value, { kind: "registration", registrationNumber: "201905030000278" });
    assert.ok(validateRegistrationLookup(q(""), { registrationNumber: "201905030000278" }).ok);
  });
  it("rejects other lengths and non-digits", () => {
    assert.equal(normaliseRegistrationNumber("20190503000027"), null);
    assert.equal(code(validateRegistrationLookup(q("number=2019050300002781"))), "invalid_registration_number");
    assert.equal(code(validateRegistrationLookup(q("number=20190503000027A"))), "invalid_registration_number");
    assert.equal(code(validateRegistrationLookup(q(""))), "missing_identifier");
  });
});

describe("configuration", () => {
  it("is unconfigured without URL and key", () => {
    assert.equal(ppsrConfig("live"), null);
    assert.equal(ppsrConfig("sandbox"), null);
    process.env.PPSR_API_URL = "https://upstream.example/api/v2";
    assert.equal(ppsrConfig("live"), null);
  });
  it("uses live credentials on the API host and sandbox on the demo host", () => {
    process.env.PPSR_API_URL = "https://upstream.example/api/v2/";
    process.env.PPSR_API_KEY = "live-key";
    assert.deepEqual(ppsrConfig("live"), { baseUrl: "https://upstream.example/api/v2", apiKey: "live-key" });
    assert.equal(ppsrConfig("sandbox"), null);
    process.env.PPSR_SANDBOX_API_URL = "https://upstream.example/api/test/v2";
    assert.deepEqual(ppsrConfig("sandbox"), { baseUrl: "https://upstream.example/api/test/v2", apiKey: "live-key" });
    assert.equal(ppsrEnvFromRequest(new Request("https://api.milypay.xyz/au-ppsr", { headers: { host: "api.milypay.xyz" } })), "live");
    assert.equal(ppsrEnvFromRequest(new Request("https://milypay.xyz/api/au-ppsr", { headers: { host: "milypay.xyz" } })), "sandbox");
  });
  it("PPSR_SANDBOX=true marks the primary credentials as sandbox", () => {
    process.env.PPSR_API_URL = "https://upstream.example/api/test/v2";
    process.env.PPSR_API_KEY = "test-key";
    process.env.PPSR_SANDBOX = "true";
    assert.equal(ppsrConfig("live"), null);
    assert.ok(ppsrConfig("sandbox"));
  });
});

const cfg = { baseUrl: "https://upstream.example/api/v2", apiKey: "k" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const completedData = {
  entity: { name: "EXAMPLE", acn: "004028077" },
  search: { type: "acn", number: "004028077", ppsrSearchNumber: "111", resultCount: 1, searchedAt: "2026-01-15T10:00:00+11:00" },
  registrations: [{ registrationNumber: "202601150000042" }],
  certificates: [
    { certificateNumber: "1110001", registrationNumber: "202601150000042", status: "completed", downloadUrl: "/api/v2/ppsr/searches/5001/certificates/1110001" },
  ],
};

describe("upstream adapter", () => {
  it("creates, polls and returns completed results", async () => {
    const calls: Array<{ url: string; method: string; auth: string | null; body: string | null }> = [];
    let polls = 0;
    const f: FetchLike = async (url, init) => {
      const h = new Headers(init?.headers);
      calls.push({ url, method: init?.method || "GET", auth: h.get("authorization"), body: (init?.body as string) ?? null });
      if (init?.method === "POST") return json({ requestId: 5001, status: "new" });
      polls++;
      return polls < 2 ? json({ requestId: 5001, status: "processing" }) : json({ requestId: 5001, status: "completed", data: completedData });
    };
    const r = await runSearch(cfg, { kind: "organisation", idType: "acn", number: "004028077" }, { fetchImpl: f, pollMs: 1, waitMs: 1000 });
    assert.equal(r.status, "completed");
    assert.equal(r.requestId, "5001");
    assert.equal(calls[0]!.url, "https://upstream.example/api/v2/ppsr/searches");
    assert.equal(calls[0]!.auth, "Bearer k");
    assert.deepEqual(JSON.parse(calls[0]!.body!), { acn: "004028077" });
    assert.equal(calls[1]!.url, "https://upstream.example/api/v2/ppsr/searches/5001");
    assert.equal(polls, 2);
  });

  it("returns pending when the wait budget runs out", async () => {
    const f: FetchLike = async (_url, init) =>
      init?.method === "POST" ? json({ requestId: 7, status: "new" }) : json({ requestId: 7, status: "processing" });
    const r = await runSearch(cfg, { kind: "registration", registrationNumber: "201905030000278" }, { fetchImpl: f, pollMs: 1, waitMs: 5 });
    assert.equal(r.status, "pending");
  });

  it("reports failed searches", async () => {
    const f: FetchLike = async (_url, init) =>
      init?.method === "POST" ? json({ requestId: 8, status: "new" }) : json({ requestId: 8, status: "failed" });
    const r = await runSearch(cfg, { kind: "registration", registrationNumber: "201905030000278" }, { fetchImpl: f, pollMs: 1 });
    assert.equal(r.status, "failed");
  });

  it("maps upstream errors to clean JSON errors without upstream text", async () => {
    const html: FetchLike = async () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } });
    await assert.rejects(createSearch(cfg, { kind: "organisation", idType: "acn", number: "004028077" }, html), (e: { status: number; code: string; message: string }) => {
      assert.equal(e.status, 502);
      assert.ok(!e.message.includes("<"));
      return true;
    });
    const auth: FetchLike = async () => json({ error: "bad key" }, 401);
    await assert.rejects(createSearch(cfg, { kind: "organisation", idType: "acn", number: "004028077" }, auth), (e: { status: number }) => e.status === 503);
    const weird: FetchLike = async () => new Response("not json", { status: 200 });
    await assert.rejects(createSearch(cfg, { kind: "organisation", idType: "acn", number: "004028077" }, weird), (e: { code: string }) => e.code === "upstream_bad_response");
    const down: FetchLike = async () => {
      throw new Error("ECONNRESET");
    };
    await assert.rejects(createSearch(cfg, { kind: "organisation", idType: "acn", number: "004028077" }, down), (e: { status: number }) => e.status === 502);
  });

  it("fetches certificate PDFs and reports pending ones", async () => {
    const pdf: FetchLike = async () => new Response("%PDF-1.4 test", { status: 200, headers: { "content-type": "application/pdf" } });
    const a = await fetchCertificate(cfg, "5001", "1110001", pdf);
    assert.equal(a.kind, "pdf");
    const pending: FetchLike = async () => json({ status: "processing" }, 202);
    assert.equal((await fetchCertificate(cfg, "5001", "1110001", pending)).kind, "pending");
    const html: FetchLike = async () => new Response("<html/>", { status: 200, headers: { "content-type": "text/html" } });
    await assert.rejects(fetchCertificate(cfg, "5001", "1110001", html), (e: { status: number }) => e.status === 502);
  });
});

describe("response shaping and tokens", () => {
  it("rewrites certificate links to Milypay URLs", () => {
    const out = shapeResult(
      { kind: "organisation", idType: "acn", number: "004028077" },
      { requestId: "5001", status: "completed", data: completedData },
      { searchId: "5001", token: "t.t" },
      "live",
    );
    const certs = out.certificates as Array<{ downloadUrl: string }>;
    assert.equal(certs[0]!.downloadUrl, "/au-ppsr/searches/5001/certificates/1110001?token=t.t");
    assert.equal(out.resultCount, 1);
    assert.equal(out.status, "completed");
    assert.ok(!JSON.stringify(out).includes("/api/v2/"));
  });

  it("signs and verifies buyer tokens bound to the search id", async () => {
    process.env.PPSR_TOKEN_SECRET = "secret";
    const s = await signSearchToken("5001", "acn:004028077", "live");
    assert.ok(s);
    const ok = await verifySearchToken(s!.token, "5001");
    assert.equal(ok?.env, "live");
    assert.equal(await verifySearchToken(s!.token, "5002"), null);
    assert.equal(await verifySearchToken(s!.token.slice(0, -2) + "xx", "5001"), null);
  });
});

describe("public copy", () => {
  const forbidden = /\b(AFSA|Austroads|NEVDIS|Business\s?API|businessapi|Checkify|MonitorHQ|PPSR\s?Cloud|ppsrcloud|InfoAgent|ASIC|Coinbase|PayAI|Cloudflare)\b/i;

  function walk(dir: string, out: string[] = []) {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(n)) out.push(p);
    }
    return out;
  }

  it("never names upstream suppliers in PPSR code", () => {
    const root = join(process.cwd(), "src");
    const files = [...walk(join(root, "app/api/au-ppsr")), join(root, "lib/ppsr.ts"), join(root, "lib/ppsr-http.ts")];
    assert.ok(files.length >= 8);
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      const m = text.match(forbidden);
      assert.equal(m, null, `${f} mentions ${m?.[0]}`);
    }
  });

  it("manifest, OpenAPI and MCP descriptions for au-ppsr are generic", () => {
    const root = join(process.cwd(), "src");
    for (const f of ["app/api/x402-manifest/route.ts", "lib/openapi.ts", "app/api/mcp/route.ts"]) {
      const lines = readFileSync(join(root, f), "utf8").split("\n");
      lines.forEach((line, i) => {
        const near = lines.slice(Math.max(0, i - 3), i + 4).join(" ");
        if (/ppsr/i.test(near)) {
          const m = line.match(forbidden);
          assert.equal(m, null, `${f}:${i + 1} mentions ${m?.[0]}`);
        }
      });
    }
  });
});
