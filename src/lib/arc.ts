// Arc testnet USDC rail for Milypay x402.
// Off unless ARC_X402=true. Production wrangler.jsonc does not set that flag.
//
// Settlement is Circle Facilitator Service (not PayAI). Circle lists `exact` on
// Arc testnet in GET https://api.circle.com/v1/facilitator/x402/supported.
// Checked 2026-12-15:
//   network  eip155:5042002
//   asset    0x3600000000000000000000000000000000000000
//   extra    { name: "USDC", version: "2" }
// The same USDC predeploy answered name() = "USDC" and decimals() = 6 on
// https://rpc.testnet.arc.io (chain id 0x4cef52 = 5042002).
//
// Config:
//   ARC_X402=true                 advertise the rail
//   ARC_PAY_TO=0x…                EVM address that receives USDC
//   ARC_SELLER_PRIVATE_KEY=0x…    key for ARC_PAY_TO (Circle keyless seller proof)
//   CIRCLE_API_KEY                optional Circle API key (Bearer). Either this
//                                 or a matching seller key is required.
//   ARC_NETWORK                   default eip155:5042002 (testnet). Do not point
//                                 this at mainnet until you mean to.
//   ARC_USDC                      optional token override ("" disables USDC)
//   CIRCLE_FACILITATOR            default https://api.circle.com/v1/facilitator/x402

import { getAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { isEvmAddress } from "./base.ts";

export const ARC_TESTNET_CHAIN_ID = 5042002;
export const ARC_MAINNET_CHAIN_ID = 5042;
export const ARC_TESTNET_CAIP2 = `eip155:${ARC_TESTNET_CHAIN_ID}`;
export const ARC_MAINNET_CAIP2 = `eip155:${ARC_MAINNET_CHAIN_ID}`;

export const ARC_TESTNET_RPC = "https://rpc.testnet.arc.io";
export const ARC_MAINNET_RPC = "https://rpc.mainnet.arc.io";
export const ARC_TESTNET_EXPLORER = "https://explorer.testnet.arc.io";
export const ARC_MAINNET_EXPLORER = "https://explorer.arc.io";
export const ARC_FAUCET_URL = "https://faucet.circle.com";

/** Circle USDC predeploy. Same address on Arc mainnet and testnet. 6 decimals. */
export const ARC_USDC = "0x3600000000000000000000000000000000000000";

export const CIRCLE_FACILITATOR_DEFAULT = "https://api.circle.com/v1/facilitator/x402";

/** EIP-712 domain Circle's exact kind advertises for Arc USDC. */
export const ARC_USDC_EXTRA = { name: "USDC", version: "2" } as const;

const SELLER_KEY = /^0x[0-9a-fA-F]{64}$/;

export type ArcAsset = {
  symbol: string;
  address: string;
  decimals: number;
  extra: { name: string; version: string };
};

export function arcPayTo(env: Record<string, string | undefined> = process.env): Address | null {
  const raw = env.ARC_PAY_TO?.trim();
  if (!isEvmAddress(raw)) return null;
  return getAddress(raw);
}

export function arcNetwork(env: Record<string, string | undefined> = process.env): string {
  return env.ARC_NETWORK?.trim() || ARC_TESTNET_CAIP2;
}

export function arcFacilitatorUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.CIRCLE_FACILITATOR?.trim() || env.ARC_FACILITATOR?.trim() || CIRCLE_FACILITATOR_DEFAULT;
  return raw.replace(/\/$/, "");
}

export function arcSellerPrivateKey(env: Record<string, string | undefined> = process.env): Hex | null {
  const raw = env.ARC_SELLER_PRIVATE_KEY?.trim();
  if (!raw) return null;
  const hex = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!SELLER_KEY.test(hex)) return null;
  return hex as Hex;
}

/** Address controlled by ARC_SELLER_PRIVATE_KEY, or null when the key is absent or invalid. */
export function arcSellerAddress(env: Record<string, string | undefined> = process.env): string | null {
  const key = arcSellerPrivateKey(env);
  if (!key) return null;
  return privateKeyToAccount(key).address;
}

/**
 * True when the 402 should list Arc USDC and the server can authenticate to
 * Circle Facilitator Service for that payTo.
 * A seller key is accepted only when it controls ARC_PAY_TO.
 */
export function arcEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.ARC_X402 !== "true") return false;
  const payTo = arcPayTo(env);
  if (!payTo) return false;
  const seller = arcSellerAddress(env);
  if (seller && seller.toLowerCase() === payTo.toLowerCase()) return true;
  return Boolean(env.CIRCLE_API_KEY?.trim());
}

/** Credentials for Circle /verify and /settle. Null when the rail is off. */
export function arcSettlementAuth(env: Record<string, string | undefined> = process.env): {
  payTo: Address;
  sellerKey: Hex | null;
  apiKey: string | null;
} | null {
  if (!arcEnabled(env)) return null;
  const payTo = arcPayTo(env);
  if (!payTo) return null;
  const seller = arcSellerAddress(env);
  const sellerKey =
    seller && seller.toLowerCase() === payTo.toLowerCase() ? arcSellerPrivateKey(env) : null;
  const apiKey = env.CIRCLE_API_KEY?.trim() || null;
  if (!sellerKey && !apiKey) return null;
  return { payTo, sellerKey, apiKey };
}

export function arcAssets(env: Record<string, string | undefined> = process.env): ArcAsset[] {
  if (!arcEnabled(env)) return [];
  const override = env.ARC_USDC;
  let address: string = ARC_USDC;
  if (override !== undefined) {
    const v = override.trim();
    if (!v || !isEvmAddress(v)) return [];
    address = getAddress(v);
  }
  return [
    {
      symbol: "USDC",
      address,
      decimals: 6,
      extra: { ...ARC_USDC_EXTRA },
    },
  ];
}

export function isArcNetwork(network: string): boolean {
  return (
    network === ARC_TESTNET_CAIP2 ||
    network === ARC_MAINNET_CAIP2 ||
    network === "arc" ||
    network === "arc-testnet"
  );
}

/** Explorer link for a settled Arc tx, or null when `network` is not Arc. */
export function arcExplorerTx(network: string, txHash: string): string | null {
  if (network === ARC_MAINNET_CAIP2 || network === "arc") return `${ARC_MAINNET_EXPLORER}/tx/${txHash}`;
  if (network === ARC_TESTNET_CAIP2 || network === "arc-testnet") {
    return `${ARC_TESTNET_EXPLORER}/tx/${txHash}`;
  }
  return null;
}
