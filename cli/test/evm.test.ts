import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BASE_NETWORK,
  PayerIsPayeeError,
  evmAddressesEqual,
  selectBaseRequirement,
} from "../src/evm-select.ts";

const AUDM = "0xeDEd6ae915B129B67A4ad49901518F2736427063";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const PAY_TO = "0xCf7a926337018317F782916e82CAC1139d0dc3B5";

const accepts = [
  {
    scheme: "exact",
    network: BASE_NETWORK,
    asset: USDC,
    amount: "10000",
    payTo: PAY_TO,
  },
  {
    scheme: "exact",
    network: BASE_NETWORK,
    asset: AUDM,
    amount: "10000000000000000",
    payTo: PAY_TO,
  },
];

describe("selectBaseRequirement", () => {
  it("picks AUDM when requested and allows a different payer", () => {
    const pick = selectBaseRequirement(accepts, "AUDM", 50, "0x34Ca19c2510Fb7C7c80065F5c12B153b5a8fB67E");
    assert.equal(pick.asset, AUDM);
    assert.equal(pick.payTo, PAY_TO);
  });

  it("refuses when the payer is the payTo fee wallet", () => {
    assert.throws(
      () => selectBaseRequirement(accepts, "AUDM", 50, PAY_TO),
      (err: unknown) => {
        assert.ok(err instanceof PayerIsPayeeError);
        assert.equal(err.payer.toLowerCase(), PAY_TO.toLowerCase());
        assert.equal(err.payTo.toLowerCase(), PAY_TO.toLowerCase());
        assert.match(err.message, /fee wallet/i);
        return true;
      },
    );
  });

  it("is case-insensitive for payer vs payTo", () => {
    assert.equal(evmAddressesEqual(PAY_TO, PAY_TO.toLowerCase()), true);
    assert.throws(
      () => selectBaseRequirement(accepts, "AUDM", 50, PAY_TO.toLowerCase()),
      PayerIsPayeeError,
    );
  });
});
