import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { annotateError, formatCliError } from "../src/errors.ts";

describe("formatCliError", () => {
  it("prints Error.name and message", () => {
    const out = formatCliError(new TypeError("fetch failed"));
    assert.match(out, /^Error: TypeError: fetch failed/m);
    assert.match(out, /network failure/i);
  });

  it("walks error.cause and shows undici syscall details", () => {
    const cause = Object.assign(new Error("getaddrinfo ENOTFOUND mainnet.base.org"), {
      code: "ENOTFOUND",
      errno: -3008,
      syscall: "getaddrinfo",
      hostname: "mainnet.base.org",
    });
    const err = new TypeError("fetch failed", { cause });
    const out = formatCliError(err);
    assert.match(out, /Error: TypeError: fetch failed/);
    assert.match(out, /cause: Error: getaddrinfo ENOTFOUND mainnet.base.org \[ENOTFOUND\]/);
    assert.match(out, /syscall=getaddrinfo/);
    assert.match(out, /hostname=mainnet.base.org/);
    assert.match(out, /MILYPAY_BASE_RPC_URL/);
  });

  it("annotates context while keeping the original as cause", () => {
    const root = new TypeError("fetch failed");
    const wrapped = annotateError(root, "Base x402 GET https://api.milypay.xyz/au-plates/check");
    const out = formatCliError(wrapped);
    assert.match(out, /Base x402 GET https:\/\/api\.milypay\.xyz\/au-plates\/check: fetch failed/);
    assert.match(out, /cause: TypeError: fetch failed/);
  });
});
