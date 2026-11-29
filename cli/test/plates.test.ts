import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { platesCommandIndex, platesPath, splitPlateArgs } from "../src/plates.ts";

describe("milypay plates args", () => {
  it("parses `plates ONESOL --state VIC`", () => {
    const a = splitPlateArgs(["ONESOL", "--state", "VIC"]);
    assert.equal(a.combination, "ONESOL");
    assert.equal(a.state, "VIC");
    assert.deepEqual(a.rest, []);
    assert.equal(platesPath(a.combination, a.state, a.vehicleType), "/au-plates/check?combination=ONESOL&state=VIC");
  });

  it("keeps global flags for parseArgs and supports --state=all and --vehicle", () => {
    const a = splitPlateArgs(["--api", "1SOL", "--state=all", "--vehicle", "motorcycle", "--rpc", "https://rpc.example"]);
    assert.equal(a.combination, "1SOL");
    assert.equal(a.state, "ALL");
    assert.equal(a.vehicleType, "motorcycle");
    assert.deepEqual(a.rest, ["--api", "--rpc", "https://rpc.example"]);
    assert.equal(
      platesPath(a.combination, a.state, a.vehicleType),
      "/au-plates/check?combination=1SOL&state=ALL&vehicleType=motorcycle",
    );
  });

  it("finds the command after global flags", () => {
    assert.equal(platesCommandIndex(["plates", "ONESOL"]), 0);
    assert.equal(platesCommandIndex(["--demo", "plates", "ONESOL"]), 1);
    assert.equal(platesCommandIndex(["--base", "https://x.test", "plate", "A1"]), 2);
    assert.equal(platesCommandIndex(["--api", "abn", "51824753556"]), -1);
  });

  it("defaults to VIC and joins spaced input", () => {
    const a = splitPlateArgs(["ONE", "SOL"]);
    assert.equal(a.combination, "ONESOL");
    assert.equal(a.state, "VIC");
  });

  it("keeps ring rail flags out of the combination", () => {
    const a = splitPlateArgs(["ONESOL", "--state", "WA", "--rail", "x402", "--ring-asset", "USDC"]);
    assert.equal(a.combination, "ONESOL");
    assert.equal(a.state, "WA");
    assert.deepEqual(a.rest, ["--rail", "x402", "--ring-asset", "USDC"]);
  });
});
