import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBusinessNameType } from "./abr.ts";
import { isDeregistered } from "./asic.ts";
import { companyLayerAccess } from "./company-layer.ts";

describe("company data layer access", () => {
  it("serves the demo host for free and withholds the paid host", () => {
    assert.equal(companyLayerAccess("milypay.xyz", false), "free");
    assert.equal(companyLayerAccess("localhost:3000", false), "free");
    assert.equal(companyLayerAccess("api.milypay.xyz", false), "withheld");
    assert.equal(companyLayerAccess("api.milypay.xyz", true), "paid");
  });
});

describe("business name types", () => {
  it("keeps business names and drops entity names", () => {
    assert.equal(isBusinessNameType("Business Name"), true);
    assert.equal(isBusinessNameType("BN"), true);
    assert.equal(isBusinessNameType("Entity Name"), false);
    assert.equal(isBusinessNameType("Trading Name"), false);
    assert.equal(isBusinessNameType(null), false);
  });
});

describe("deregistered status", () => {
  it("is true for DRGD or a deregistration date", () => {
    assert.equal(isDeregistered("DRGD", null), true);
    assert.equal(isDeregistered("REGD", "2020-01-01"), true);
    assert.equal(isDeregistered("REGD", null), false);
    assert.equal(isDeregistered("SOFF", null), false);
  });
});
