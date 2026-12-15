#!/usr/bin/env node
// Arc testnet USDC demo client for Milypay.
//
// An agent calls a paid route, reads the HTTP 402 challenge, signs an EIP-3009
// TransferWithAuthorization for Circle USDC on Arc testnet, and retries.
// Milypay verifies and settles through Circle Facilitator Service.
//
// Keys stay in the environment. This file never contains a private key.
//
//   ARC_SELLER_PRIVATE_KEY / ARC_PAY_TO   server side (see docs/ARC.md)
//   MILYPAY_ARC_BUYER_PRIVATE_KEY         this client (0x + 64 hex)
//
// Fund the buyer from https://faucet.circle.com (Arc Testnet, USDC).
// The public faucet uses a captcha, so a human has to request the drip.

import http from "node:http";
import https from "node:https";
import { privateKeyToAccount } from "viem/accounts";

const ARC_NETWORK = "eip155:5042002";
const ARC_CHAIN_ID = 5042002;
const ARC_USDC = "0x3600000000000000000000000000000000000000";
const ARC_RPC = process.env.ARC_RPC_URL || "https://rpc.testnet.arc.io";
const FAUCET = "https://faucet.circle.com";

const ORIGIN = process.env.MILYPAY_DEMO_ORIGIN || "http://127.0.0.1:3000";
const HOST = process.env.MILYPAY_DEMO_HOST || "api.localhost";
const CHALLENGE_PATH = process.env.MILYPAY_DEMO_CHALLENGE_PATH || "/api/au-business/abn/55695484756";
const PAY_PATH = process.env.MILYPAY_DEMO_PATH || "/api/au-plates";

const TRANSFER_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};

function buyerKey() {
  const raw = process.env.MILYPAY_ARC_BUYER_PRIVATE_KEY?.trim();
  if (!raw) {
    console.error("Set MILYPAY_ARC_BUYER_PRIVATE_KEY to a 0x + 64 hex testnet key. Do not commit it.");
    process.exit(1);
  }
  const hex = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    console.error("MILYPAY_ARC_BUYER_PRIVATE_KEY must be 0x followed by 64 hex characters.");
    process.exit(1);
  }
  return hex;
}

function request(path, headers = {}) {
  const url = new URL(ORIGIN);
  const lib = url.protocol === "https:" ? https : http;
  const port = url.port || (url.protocol === "https:" ? 443 : 80);
  const hostHeader = HOST.includes(":") ? HOST : `${HOST}:${port}`;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port,
        path,
        method: "GET",
        headers: { host: hostHeader, accept: "application/json", ...headers },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

function header(res, name) {
  const value = res.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] || "";
  return value || "";
}

function decodeChallenge(res) {
  const raw = header(res, "payment-required");
  if (!raw) return null;
  return JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
}

function arcAccept(challenge) {
  const accepts = Array.isArray(challenge?.accepts) ? challenge.accepts : [];
  return (
    accepts.find(
      (item) => item && item.scheme === "exact" && (item.network === ARC_NETWORK || item.network === "arc-testnet"),
    ) || null
  );
}

async function rpc(method, params) {
  const res = await fetch(ARC_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "rpc error");
  return json.result;
}

async function usdcBalance(address) {
  const data = "0x70a08231" + address.slice(2).toLowerCase().padStart(64, "0");
  const result = await rpc("eth_call", [{ to: ARC_USDC, data }, "latest"]);
  return BigInt(result);
}

function formatUnits(amount) {
  const whole = amount / 1_000_000n;
  const frac = (amount % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

function faucetInstructions(address) {
  console.log("");
  console.log("The buyer wallet has no Arc testnet USDC yet. A human has to use the Circle faucet:");
  console.log(`  1. Open ${FAUCET}`);
  console.log("  2. Choose network Arc Testnet and token USDC.");
  console.log(`  3. Paste this address: ${address}`);
  console.log("  4. Complete the captcha and request the drip (20 testnet USDC per address every 2 hours).");
  console.log("  5. Re-run this script. It pays only after balanceOf shows enough USDC.");
  console.log("Testnet USDC has no real-world value. Do not send a mainnet key.");
}

function randomNonce() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let hex = "0x";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return hex;
}

async function pay(path, account) {
  const first = await request(path);
  console.log(`GET ${path} -> HTTP ${first.status}`);
  if (first.status !== 402) {
    console.log(first.body.slice(0, 800));
    throw new Error(`Expected HTTP 402 from ${path}. Is the server running with X402_ENABLED=true and Host ${HOST}?`);
  }
  const challenge = decodeChallenge(first);
  const accept = arcAccept(challenge);
  if (!accept) {
    const networks = [...new Set((challenge?.accepts || []).map((item) => item.network))];
    throw new Error(`No Arc testnet accept in this 402. Networks offered: ${networks.join(", ") || "(none)"}`);
  }
  const offered = [...new Set((challenge.accepts || []).filter((item) => item.scheme === "exact").map((item) => item.network))];
  console.log(`Exact networks in this 402: ${offered.join(", ")}`);
  console.log(
    `402 accept: ${formatUnits(BigInt(accept.amount))} USDC on ${accept.network} to ${accept.payTo} (asset ${accept.asset})`,
  );
  const price = BigInt(accept.amount);
  const balance = await usdcBalance(account.address);
  console.log(`Buyer ${account.address} USDC balance: ${formatUnits(balance)}`);
  if (balance < price) {
    faucetInstructions(account.address);
    return { funded: false };
  }
  if (account.address.toLowerCase() === String(accept.payTo).toLowerCase()) {
    throw new Error("Buyer and payTo are the same address. Use a separate MILYPAY_ARC_BUYER_PRIVATE_KEY.");
  }

  const validBefore = BigInt(Math.floor(Date.now() / 1000) + Number(accept.maxTimeoutSeconds || 60));
  const nonce = randomNonce();
  const name = accept.extra?.name || "USDC";
  const version = accept.extra?.version || "2";
  const signature = await account.signTypedData({
    domain: {
      name,
      version,
      chainId: ARC_CHAIN_ID,
      verifyingContract: accept.asset,
    },
    types: TRANSFER_TYPES,
    primaryType: "TransferWithAuthorization",
    message: {
      from: account.address,
      to: accept.payTo,
      value: price,
      validAfter: 0n,
      validBefore,
      nonce,
    },
  });

  const paymentPayload = {
    x402Version: 2,
    resource: challenge.resource,
    accepted: accept,
    payload: {
      signature,
      authorization: {
        from: account.address,
        to: accept.payTo,
        value: price.toString(),
        validAfter: "0",
        validBefore: validBefore.toString(),
        nonce,
      },
    },
  };
  const paid = await request(path, {
    "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify(paymentPayload)).toString("base64"),
  });
  console.log(`Paid retry -> HTTP ${paid.status}`);
  const tx = header(paid, "x-milypay-tx");
  const explorer = header(paid, "x-milypay-explorer");
  if (tx) console.log(`Transaction: ${tx}`);
  if (explorer) console.log(`Explorer: ${explorer}`);
  try {
    const json = JSON.parse(paid.body);
    const preview = JSON.stringify(json, null, 2);
    console.log(preview.length > 2000 ? `${preview.slice(0, 2000)}\n…` : preview);
  } catch {
    console.log(paid.body.slice(0, 800));
  }
  if (paid.status !== 200 || !tx) {
    throw new Error("The paid call did not return data and a transaction hash.");
  }
  return { funded: true, tx, explorer };
}

async function showChallenge(path) {
  const res = await request(path);
  console.log(`Challenge GET ${path} -> HTTP ${res.status}`);
  if (res.status !== 402) {
    console.log(res.body.slice(0, 500));
    return;
  }
  const challenge = decodeChallenge(res);
  const accept = arcAccept(challenge);
  if (!accept) {
    console.log("Arc testnet is not in this 402. Set ARC_X402=true on the server.");
    return;
  }
  const offered = [...new Set((challenge.accepts || []).filter((item) => item.scheme === "exact").map((item) => item.network))];
  console.log(`Exact networks in this 402: ${offered.join(", ")}`);
  console.log(
    `ABN 402 lists Arc: ${formatUnits(BigInt(accept.amount))} USDC, network ${accept.network}, asset ${accept.asset}, payTo ${accept.payTo}`,
  );
  const extra = accept.extra ? JSON.stringify(accept.extra) : "{}";
  console.log(`EIP-712 extra: ${extra}`);
}

const account = privateKeyToAccount(buyerKey());
const balanceOnly = process.argv.includes("--balance");

if (balanceOnly) {
  const balance = await usdcBalance(account.address);
  console.log(`${account.address} ${formatUnits(balance)} USDC on Arc testnet`);
  if (balance === 0n) faucetInstructions(account.address);
  process.exit(balance === 0n ? 2 : 0);
}

console.log("Milypay Arc testnet demo");
console.log(`Buyer ${account.address}`);
if (CHALLENGE_PATH !== PAY_PATH) await showChallenge(CHALLENGE_PATH);
const result = await pay(PAY_PATH, account);
if (!result.funded) process.exit(2);
console.log("Paid call returned data. Circle Facilitator Service settled USDC on Arc testnet.");
