import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ringToAtomic } from "../../ring/src/protocol.ts";
import { atomicBigInt, atomicString, audPrice } from "../../ring/src/amount.ts";
import { toAtomic } from "./money.ts";
import { readSettleVerdict, readVerifyVerdict } from "./x402-protocol.ts";

const payerSource = readFileSync(fileURLToPath(new URL("../../ring/src/payer.ts", import.meta.url)), "utf8");

describe("human prices", () => {
  it("accepts the decimal strings the catalogues advertise", () => {
    for (const raw of ["0", "0.2", "0.002", "12.00", "0.000000000000000001"]) {
      assert.equal(audPrice(raw), raw);
    }
  });

  it("rejects amounts the old splitter would mis-parse", () => {
    for (const raw of ["", " ", "0.002.1", "-1", "-0", "1e-3", "01", "0.", ".1", "$1", "1,000", "1.", "0.0000000000000000001"]) {
      assert.throws(() => audPrice(raw), /src\/lib\/prices\.ts/);
    }
  });

  it("truncates extra fractional digits and never rounds up", () => {
    assert.equal(toAtomic(audPrice("0.002"), 6), "2000");
    assert.equal(toAtomic(audPrice("0.002"), 9), "2000000");
    assert.equal(toAtomic(audPrice("0.002"), 18), "2000000000000000");
    assert.equal(toAtomic(audPrice("12.00"), 18), "12000000000000000000");
    assert.equal(toAtomic(audPrice("1"), 18), "1000000000000000000");
    assert.equal(toAtomic(audPrice("0.000000000000000001"), 18), "1");
    assert.equal(toAtomic(audPrice("0.0000001"), 6), "0");
    assert.equal(toAtomic(audPrice("1.9"), 0), "1");
    assert.equal(atomicString(audPrice("0.002"), 6), toAtomic(audPrice("0.002"), 6));
    assert.equal(atomicBigInt(audPrice("0.002"), 6), BigInt(2000));
    assert.throws(() => toAtomic(audPrice("0.002"), -1), /decimals/);
    assert.throws(() => toAtomic(audPrice("0.002"), 1.5), /decimals/);
  });

  it("keeps ring conversion on the same function", () => {
    assert.equal(ringToAtomic("0.002", 6), toAtomic(audPrice("0.002"), 6));
    assert.equal(ringToAtomic("12.00", 6), "12000000");
    assert.throws(() => ringToAtomic("0.002.1", 6), /prices\.ts/);
    assert.match(payerSource, /atomicBigInt\(audPrice\(human\.trim\(\)\)/);
  });

  it("treats facilitator success as a verdict, not a truthy transaction id", () => {
    assert.deepEqual(readVerifyVerdict(true, { isValid: true }), { state: "valid" });
    assert.deepEqual(readVerifyVerdict(true, { isValid: "true" }), { state: "invalid" });
    assert.deepEqual(readSettleVerdict(true, { success: false, transaction: "sig" }), { state: "rejected" });
    assert.deepEqual(readSettleVerdict(true, { success: true }), { state: "settled" });
    assert.deepEqual(readSettleVerdict(true, { transaction: "sig" }), { state: "settled" });
    assert.deepEqual(readSettleVerdict(true, {}), { state: "rejected" });
    assert.deepEqual(readSettleVerdict(false, { success: true, transaction: "sig" }), { state: "rejected" });
  });
});
