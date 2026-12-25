import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { recoverTypedDataAddress } from "viem";
import {
  ARC_TESTNET_CAIP2,
  ARC_USDC,
  ARC_USDC_EXTRA,
  arcAssets,
  arcEnabled,
  arcPayTo,
  arcSellerAddress,
} from "./arc.ts";
import { advertisedRails } from "./settlement-rails.ts";
import {
  buildSellerProof,
  circleSettle,
  circleVerify,
  paymentIdentifierFor,
  withPaymentIdentifier,
} from "./circle-facilitator.ts";

const SELLER = generatePrivateKey();
const SELLER_ADDRESS = privateKeyToAccount(SELLER).address;
const OTHER = "0x1111111111111111111111111111111111111111";

function arcEnv(extra: Record<string, string> = {}): Record<string, string> {
  return {
    ARC_X402: "true",
    ARC_PAY_TO: SELLER_ADDRESS,
    ARC_SELLER_PRIVATE_KEY: SELLER,
    ...extra,
  };
}

describe("Arc testnet rail", () => {
  it("stays off unless the flag, payTo, and Circle auth are all set", () => {
    assert.equal(arcEnabled({}), false);
    assert.equal(arcEnabled({ ARC_X402: "true" }), false);
    assert.equal(arcEnabled({ ARC_X402: "true", ARC_PAY_TO: "0x1234" }), false);
    assert.equal(arcEnabled({ ARC_X402: "true", ARC_PAY_TO: OTHER }), false);
    assert.equal(arcEnabled({ ARC_X402: "true", ARC_PAY_TO: OTHER, ARC_SELLER_PRIVATE_KEY: SELLER }), false);
    assert.equal(arcEnabled(arcEnv()), true);
    assert.equal(arcEnabled({ ARC_X402: "true", ARC_PAY_TO: OTHER, CIRCLE_API_KEY: "key_test" }), true);
    assert.equal(arcPayTo({ ARC_PAY_TO: ` ${SELLER_ADDRESS.toLowerCase()} ` }), SELLER_ADDRESS);
    assert.equal(arcSellerAddress({ ARC_SELLER_PRIVATE_KEY: SELLER.slice(2) }), SELLER_ADDRESS);
  });

  it("advertises Circle USDC on Arc testnet without dropping Solana or Base", () => {
    const assets = arcAssets(arcEnv());
    assert.equal(assets.length, 1);
    assert.equal(assets[0]!.symbol, "USDC");
    assert.equal(assets[0]!.address, ARC_USDC);
    assert.equal(assets[0]!.decimals, 6);
    assert.deepEqual(assets[0]!.extra, ARC_USDC_EXTRA);
    assert.deepEqual(arcAssets(arcEnv({ ARC_USDC: "" })), []);

    const rails = advertisedRails({
      ...arcEnv(),
      PAY_TO_WALLET: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
      BASE_PAY_TO: "0xCf7a926337018317F782916e82CAC1139d0dc3B5",
    });
    assert.deepEqual(
      rails.map((r) => r.id),
      ["solana", "base", "arc"],
    );
    assert.equal(rails[2]!.network, ARC_TESTNET_CAIP2);
    assert.deepEqual(rails[2]!.assets, ["USDC"]);
  });
});

describe("Circle seller proof", () => {
  it("recovers the payTo key and binds the exact body", async () => {
    const body = JSON.stringify({ hello: "arc" });
    const proof = await buildSellerProof({
      purpose: "verify",
      method: "POST",
      body,
      network: ARC_TESTNET_CAIP2,
      payTo: SELLER_ADDRESS,
      sellerKey: SELLER,
      now: 1_700_000_000,
      nonce: `0x${"ab".repeat(32)}` as `0x${string}`,
    });
    const envelope = JSON.parse(Buffer.from(proof, "base64url").toString("utf8")) as {
      signature: `0x${string}`;
      nonce: `0x${string}`;
      payTo: string;
      issuedAt: number;
      expiresAt: number;
    };
    assert.equal(envelope.payTo, SELLER_ADDRESS);
    assert.equal(envelope.issuedAt, 1_700_000_000);
    const recovered = await recoverTypedDataAddress({
      domain: { name: "Circle Facilitator Seller Request", version: "1", chainId: 5042002 },
      types: {
        SellerRequest: [
          { name: "purpose", type: "string" },
          { name: "method", type: "string" },
          { name: "bodyHash", type: "bytes32" },
          { name: "network", type: "string" },
          { name: "payTo", type: "address" },
          { name: "nonce", type: "bytes32" },
          { name: "issuedAt", type: "uint64" },
          { name: "expiresAt", type: "uint64" },
        ],
      },
      primaryType: "SellerRequest",
      message: {
        purpose: "verify",
        method: "POST",
        bodyHash: (await import("viem")).keccak256((await import("viem")).toBytes(body)),
        network: ARC_TESTNET_CAIP2,
        payTo: SELLER_ADDRESS,
        nonce: envelope.nonce,
        issuedAt: BigInt(envelope.issuedAt),
        expiresAt: BigInt(envelope.expiresAt),
      },
      signature: envelope.signature,
    });
    assert.equal(recovered, SELLER_ADDRESS);
  });

  it("verifies then settles, polling when Circle returns settlement_pending", async () => {
    const seen: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      seen.push(url);
      const headers = new Headers(init?.headers);
      assert.ok(headers.get("facilitator-seller-proof"));
      assert.equal(headers.get("authorization"), null);
      if (url.endsWith("/verify")) {
        return new Response(JSON.stringify({ isValid: true, payer: SELLER_ADDRESS }), { status: 200 });
      }
      if (url.endsWith("/settle")) {
        return new Response(
          JSON.stringify({
            success: false,
            errorReason: "settlement_pending",
            transaction: "",
            extensions: { "settlement-status": { paymentId: "pay_arc_test", status: "pending" } },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          status: "completed",
          transaction: "0x" + "cd".repeat(32),
          payer: OTHER,
          network: ARC_TESTNET_CAIP2,
          amount: "1000",
          paymentId: "pay_arc_test",
        }),
        { status: 200 },
      );
    };
    const payload = {
      x402Version: 2,
      payload: { signature: "0x" + "11".repeat(65) },
    };
    const body = withPaymentIdentifier({
      x402Version: 2,
      paymentPayload: payload,
      paymentRequirements: { scheme: "exact", network: ARC_TESTNET_CAIP2, amount: "1000" },
    }) as { paymentPayload: { extensions: { "payment-identifier": { info: { id: string } } } } };
    assert.equal(body.paymentPayload.extensions["payment-identifier"].info.id, paymentIdentifierFor(payload));
    const json = JSON.stringify(body);
    const ctx = {
      facilitatorUrl: "https://facilitator.example/v1/facilitator/x402",
      network: ARC_TESTNET_CAIP2,
      payTo: SELLER_ADDRESS,
      sellerKey: SELLER,
      apiKey: null,
      fetchImpl,
      sleep: async () => {},
    };
    const verified = await circleVerify(ctx, json);
    assert.equal(verified.ok, true);
    const settled = await circleSettle(ctx, json);
    assert.equal(settled.ok, true);
    if (settled.ok) assert.equal(settled.settlement.transaction, "0x" + "cd".repeat(32));
    assert.ok(seen.some((url) => url.endsWith("/status/pay_arc_test")));
  });
});
