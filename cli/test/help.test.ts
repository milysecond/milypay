import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commandHelp, resolveHelp, usage } from "../src/help.ts";

const VERSION = "0.3.1";

describe("milypay help", () => {
  it("puts a tidy Examples section on global help", () => {
    const text = usage(VERSION);
    assert.match(text, /^milypay v/m);
    const idx = text.indexOf("Examples:");
    assert.ok(idx >= 0, "missing Examples: heading");
    const examples = text.slice(idx);
    for (const snippet of [
      "milypay --demo abn 55695484756",
      "milypay acn 695484756",
      "milypay company 695484756",
      "milypay company Milysec",
      "milypay business search Milysec",
      "milypay company-extract search Milysec",
      "milypay company-extract company 695484756",
      "milypay bsb 062-000",
      'milypay weather "1 Collins St, Melbourne VIC 3000"',
      "milypay plates ONESOL --state WA",
      "milypay postage --from 3000 --to 2000 --weight 1 --length 20 --width 15 --height 10",
      "milypay cpi",
      "milypay transit vic alerts",
      "milypay check postcode 3000",
      "milypay --demo bsb 062-000",
      "export MILYPAY_EVM_PRIVATE_KEY=0x...",
      "milypay --api --network base --asset AUDM bsb 062-000",
      "export MILYPAY_PRIVATE_KEY=<base58 secret>",
      "milypay --api bsb 062-000",
      "milypay help company-extract",
    ]) {
      assert.ok(examples.includes(snippet), `missing example: ${snippet}`);
    }
    assert.doesNotMatch(text, /acceleon/i);
    assert.doesNotMatch(text, /Official ASIC extract/i);
  });

  it("documents the company-extract name → NNI → purchase flow", () => {
    const text = commandHelp("company-extract", VERSION);
    assert.match(text, /company-extract search Milysec/);
    assert.match(text, /company-extract company 695484756/);
    assert.match(text, /company-extract purchase 695484756 --type current/);
    assert.doesNotMatch(text, /milypay asic/);
    assert.doesNotMatch(text, /acceleon/i);
  });

  it("uses a WA plate example and domestic postage dimensions", () => {
    assert.match(commandHelp("plates", VERSION), /ONESOL --state WA/);
    assert.match(commandHelp("postage", VERSION), /--length 20 --width 15 --height 10/);
  });

  it("resolves global, topic, and per-command --help", () => {
    assert.equal(resolveHelp({ help: true, _: [] }, VERSION), usage(VERSION));
    assert.equal(resolveHelp({ help: false, _: [] }, VERSION), usage(VERSION));
    assert.equal(resolveHelp({ help: false, _: ["help"] }, VERSION), usage(VERSION));
    assert.equal(resolveHelp({ help: false, _: ["help", "company-extract"] }, VERSION), commandHelp("company-extract", VERSION));
    assert.equal(resolveHelp({ help: true, _: ["company-extract"] }, VERSION), commandHelp("company-extract", VERSION));
    assert.equal(resolveHelp({ help: true, _: ["plate"] }, VERSION), commandHelp("plates", VERSION));
    assert.equal(resolveHelp({ help: true, _: ["au-ppsr"] }, VERSION), commandHelp("ppsr", VERSION));
    assert.match(commandHelp("ppsr", VERSION), /ppsr sample/);
    assert.doesNotMatch(commandHelp("ppsr", VERSION), /afsa|austroads|nevdis|business api|ppsr cloud|infoagent/i);
    // hidden aliases still resolve to the new help text
    assert.equal(resolveHelp({ help: false, _: ["help", "asic"] }, VERSION), commandHelp("company-extract", VERSION));
    assert.equal(resolveHelp({ help: true, _: ["asic"] }, VERSION), commandHelp("company-extract", VERSION));
    assert.equal(resolveHelp({ help: true, _: ["asic-extract"] }, VERSION), commandHelp("company-extract", VERSION));
    assert.equal(resolveHelp({ help: false, _: ["abn", "55695484756"] }, VERSION), null);
  });

  it("falls back for unknown commands", () => {
    const text = commandHelp("nope", VERSION);
    assert.match(text, /Unknown command: nope/);
    assert.match(text, /Examples:/);
  });
});
