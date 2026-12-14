import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ftsExpr, isValidAbn, isValidAcn, validateAbn, validateAcn, validateLimit, validateQuery } from "./company-validate.ts";
import { attributionBlock, attributionFor, attributionHeader } from "./company-attribution.ts";
import { readFileSync } from "node:fs";

describe("ACN / ABN validation (before payment)", () => {
  it("accepts real ACNs and rejects bad check digits", () => {
    assert.equal(isValidAcn("004028077"), true); // BHP Group
    assert.equal(isValidAcn("695484756"), true); // Milysec
    assert.equal(isValidAcn("004028078"), false);
    const v = validateAcn("004 028 077");
    assert.deepEqual(v, { ok: true, value: "004028077" });
    const bad = validateAcn("004028078");
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.body.code, "invalid_acn_checksum");
    const short = validateAcn("12345");
    assert.equal(short.ok, false);
    if (!short.ok) assert.equal(short.body.code, "invalid_acn");
  });
  it("accepts real ABNs and rejects bad checksums", () => {
    assert.equal(isValidAbn("49004028077"), true);
    assert.equal(isValidAbn("55695484756"), true);
    assert.equal(isValidAbn("49004028078"), false);
    assert.deepEqual(validateAbn("49 004 028 077"), { ok: true, value: "49004028077" });
    const bad = validateAbn("12345678901");
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.status, 400);
  });
});

describe("query validation", () => {
  it("rejects empty, short and symbol-only queries", () => {
    for (const [q, code] of [["", "empty_query"], ["   ", "empty_query"], ["a", "query_too_short"], ["!!", "invalid_query"]] as const) {
      const r = validateQuery(new URLSearchParams(q ? { q } : {}));
      assert.equal(r.ok, false, q);
      if (!r.ok) assert.equal(r.body.code, code);
    }
    assert.equal(validateQuery(new URLSearchParams({ q: "x".repeat(121) })).ok, false);
  });
  it("accepts name or q", () => {
    assert.deepEqual(validateQuery(new URLSearchParams({ name: " bhp " }), ["name", "q"]), { ok: true, value: "bhp" });
    assert.deepEqual(validateQuery(new URLSearchParams({ q: "smith" })), { ok: true, value: "smith" });
  });
  it("clamps limit", () => {
    assert.equal(validateLimit(new URLSearchParams({ limit: "999" }), 10, 25), 25);
    assert.equal(validateLimit(new URLSearchParams({ limit: "0" }), 10, 25), 1);
    assert.equal(validateLimit(new URLSearchParams({ limit: "x" }), 10, 25), 10);
  });
  it("builds FTS expressions and drops common register words", () => {
    assert.equal(ftsExpr("BHP Group"), '"bhp" AND "group"*');
    assert.equal(ftsExpr("smith plumbing pty ltd"), '"smith" AND "plumbing"*');
    assert.equal(ftsExpr("pty ltd"), '"pty" AND "ltd"*');
    assert.equal(ftsExpr("a b"), '"a" AND "b"');
    assert.equal(ftsExpr("!!"), "");
  });
});

describe("CC BY 3.0 AU attribution", () => {
  it("names licensor, title, URI, licence, changes and non-endorsement", () => {
    for (const k of ["companies", "business_names"] as const) {
      const a = attributionFor(k);
      assert.match(a, /Australian Securities and Investments Commission/);
      assert.match(a, /ASIC (Company|Business Names) Dataset/);
      assert.match(a, /https:\/\/data\.gov\.au\/data\/dataset\/asic-/);
      assert.match(a, /CC BY 3\.0 AU \(https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/au\/\)/);
      assert.match(a, /Reformatted and combined by Milypay; not endorsed by ASIC\./);
    }
  });
  it("builds the response block and an ASCII header", () => {
    const b = attributionBlock(["companies", "business_names", "companies"], { companies: "2026-11-23" });
    assert.equal(b.licence.datasets.length, 2);
    assert.equal(b.licence.terms, "https://milypay.xyz/terms#data-licences");
    assert.equal(b.licence.datasets[0].asAt, "2026-11-23");
    assert.match(attributionHeader(["companies"]), /^[\x20-\x7e]+$/);
  });
  it("terms page carries both attribution lines and the reuse section", () => {
    const MD_TERMS = readFileSync(new URL("./terms.ts", import.meta.url), "utf8");
    assert.ok(MD_TERMS.includes('${attributionFor("companies")}'));
    assert.ok(MD_TERMS.includes('${attributionFor("business_names")}'));
    assert.match(MD_TERMS, /\{#data-licences\}/);
    assert.match(MD_TERMS, /What you must do when you reuse the data/);
  });
});
