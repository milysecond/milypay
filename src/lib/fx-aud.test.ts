import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rbaDateToIso, usdAudFromRbaF11 } from "./fx-aud.ts";

const CSV = `F11.1  EXCHANGE RATES
Title,A$1=USD,Other
Description,AUD/USD Exchange Rate,Index
Units,USD,Index
27-Nov-2026,0.6500,61.0
`;

describe("RBA F11.1", () => {
  it("inverts A$1=USD into AUD per USD", () => {
    const quote = usdAudFromRbaF11(CSV);
    assert.ok(quote);
    assert.equal(quote.asOf, "2026-11-27");
    assert.equal(quote.source, "RBA F11.1 FXRUSD");
    assert.equal(quote.audPerUnit, "1.53846154");
  });

  it("uses the latest dated row", () => {
    const quote = usdAudFromRbaF11(`${CSV}28-Nov-2026,0.5000,60\n`);
    assert.equal(quote?.audPerUnit, "2");
    assert.equal(quote?.asOf, "2026-11-28");
  });

  it("parses RBA dates", () => {
    assert.equal(rbaDateToIso("03-Jan-2023"), "2023-01-03");
    assert.equal(rbaDateToIso("nope"), null);
  });
});
