import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { businessNamesPath, companyPath, deregisteredPath } from "../src/company-data.ts";

describe("milypay company-data paths", () => {
  it("routes company input by shape", () => {
    assert.equal(companyPath("004 028 077"), "/au-company/acn/004028077");
    assert.equal(companyPath("49 004 028 077"), "/au-company/abn/49004028077");
    assert.equal(companyPath("BHP Group"), "/au-company/search?name=BHP+Group");
    assert.equal(companyPath("7-Eleven"), "/au-company/search?name=7-Eleven");
  });
  it("builds deregistered search", () => {
    assert.equal(deregisteredPath(" copperco "), "/au-company/deregistered?q=copperco");
  });
  it("builds business-name lookups and searches", () => {
    assert.equal(businessNamesPath(["49004028077"]), "/au-business-names/49004028077");
    assert.equal(businessNamesPath(["smith", "plumbing"]), "/au-company/business-names/search?q=smith+plumbing");
    assert.equal(businessNamesPath(["cancelled", "smith"]), "/au-company/business-names/search?q=smith&status=cancelled");
  });
});
