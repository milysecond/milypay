import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTillAmount, parseTillQuery, tillEnabled, tillPageUrl, TILL_MAX_AUD } from "./till.ts";

describe("till", () => {
  it("is off unless TILL_ENABLED is the string true", () => {
    assert.equal(tillEnabled(undefined), false);
    assert.equal(tillEnabled(""), false);
    assert.equal(tillEnabled("false"), false);
    assert.equal(tillEnabled("true"), true);
  });

  it("accepts a decimal AUD amount up to the cap and rejects the rest", () => {
    const ok = parseTillAmount("12.5");
    assert.equal(ok.ok && ok.amount, "12.50");
    assert.equal(parseTillAmount(String(TILL_MAX_AUD)).ok, true);
    assert.equal(parseTillAmount("0").ok, false);
    assert.equal(parseTillAmount("0.00").ok, false);
    assert.equal(parseTillAmount("500.01").ok, false);
    assert.equal(parseTillAmount("12.345").ok, false);
    assert.equal(parseTillAmount("-1").ok, false);
    assert.equal(parseTillAmount("012").ok, false);
    assert.equal(parseTillAmount("").ok, false);
  });

  it("builds a sale with GST from the existing valuation", () => {
    const parsed = parseTillQuery(new URLSearchParams("amount=11.00&till=1&ref=abc"), { venueId: "coe" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.sale.amount, "11.00");
    assert.equal(parsed.sale.gst, "1");
    assert.equal(parsed.sale.venue, "coe");
    assert.equal(parsed.sale.till, "1");
    assert.equal(parsed.sale.ref, "abc");
    assert.match(parsed.sale.description, /Till coe 1 ref abc/);
  });

  it("defaults the venue and rejects a bad till id", () => {
    const parsed = parseTillQuery(new URLSearchParams("amount=1&till=front&ref=r1"), {});
    assert.equal(parsed.ok && parsed.sale.venue, "coe");
    const bad = parseTillQuery(new URLSearchParams("amount=1&till=has space&ref=r1"), {});
    assert.equal(bad.ok, false);
  });

  it("encodes the landing page URL", () => {
    const url = tillPageUrl("https://coe.milypay.xyz", {
      amount: "12.50",
      till: "1",
      ref: "abc",
      venue: "coe",
    });
    assert.equal(url, "https://coe.milypay.xyz/?amount=12.50&till=1&ref=abc&venue=coe");
  });
});
