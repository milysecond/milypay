import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { x402FundingHint } from "./moneygram.ts";
import { deprecatedKeySchemas, statusPaymentFields } from "./response-aliases.ts";

describe("deprecated response keys", () => {
  it("returns the 402 funding hint on the current key and the old key", () => {
    const hint = x402FundingHint("0.002");
    assert.ok(hint.topUp);
    assert.equal(hint.moneygram, hint.topUp);
    assert.equal(hint.topUp.demoUi, "https://milypay.xyz/fund");
    assert.equal(hint.moneygram.session, hint.topUp.session);
  });

  it("returns status payment fields on the current keys and the old keys", () => {
    const fields = statusPaymentFields({
      configured: true,
      extracts: false,
      environment: "test",
      demoSandbox: true,
    });
    assert.equal(fields.moneygram, fields.walletFunding);
    assert.equal(fields.businessapi, fields.extracts);
    assert.equal(fields.walletFunding.funding, true);
    assert.equal(fields.walletFunding.demo, "/fund");
    assert.equal(fields.extracts.configured, true);
    assert.equal(fields.extracts.extracts, false);
    assert.equal(fields.extracts.demoSandbox, true);
    assert.deepEqual(fields.businessapi, fields.extracts);
  });

  it("marks the old keys deprecated in the OpenAPI schemas", () => {
    const schemas = deprecatedKeySchemas();
    assert.equal(schemas.FundingHint.properties.moneygram.deprecated, true);
    assert.equal(schemas.Status.properties.moneygram.deprecated, true);
    assert.equal(schemas.Status.properties.businessapi.deprecated, true);
    assert.equal("deprecated" in schemas.Status.properties.walletFunding, false);
    assert.equal("deprecated" in schemas.Status.properties.extracts, false);
  });
});
