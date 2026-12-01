// Base mainnet (eip155:8453) x402 payments for milypay-sdk (same logic as cli/src/evm.ts).
//
// Key: options.evmPrivateKey or MILYPAY_EVM_PRIVATE_KEY (0x + 64 hex).
// Network: options.network or MILYPAY_NETWORK=base|solana. Only an EVM key -> Base;
// both keys -> Solana unless network is "base".
// Asset: options.asset or MILYPAY_ASSET=USDC|AUDM (default USDC). AUDM uses Permit2 and a
// gasless EIP-2612 permit, which reads the chain via MILYPAY_BASE_RPC_URL (default mainnet.base.org).

import { x402Client } from "@x402/core/client";
import { ExactEvmScheme } from "@x402/evm";
import { wrapFetchWithPayment } from "@x402/fetch";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

export const BASE_NETWORK = "eip155:8453";
export const BASE_RPC_DEFAULT = "https://mainnet.base.org";

/** Known Base assets: address (lowercase) -> symbol/decimals. */
export const BASE_ASSETS: Record<string, { symbol: string; decimals: number }> = {
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { symbol: "USDC", decimals: 6 },
  "0xeded6ae915b129b67a4ad49901518f2736427063": { symbol: "AUDM", decimals: 18 },
};

const ENV_KEYS = ["MILYPAY_EVM_PRIVATE_KEY", "EVM_PRIVATE_KEY"] as const;

export type EvmWallet = { address: string; account: PrivateKeyAccount; source: string };

export function evmWalletFromKey(raw: string, source = "options.evmPrivateKey"): EvmWallet {
  const trimmed = raw.trim();
  const hex = trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`Invalid EVM key in ${source}: expected 0x + 64 hex characters`);
  }
  const account = privateKeyToAccount(hex as `0x${string}`);
  return { address: account.address, account, source };
}

export function loadEvmWallet(): EvmWallet | null {
  for (const name of ENV_KEYS) {
    const raw = process.env[name]?.trim();
    if (!raw) continue;
    const hex = raw.startsWith("0x") ? raw : `0x${raw}`;
    if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
      throw new Error(`Invalid secret in ${name}: expected 0x + 64 hex characters`);
    }
    const account = privateKeyToAccount(hex as `0x${string}`);
    return { address: account.address, account, source: name };
  }
  return null;
}

export type PayNetwork = "solana" | "base";

/** Which rail to pay on, given which keys exist. */
export function choosePayNetwork(hasSolana: boolean, hasEvm: boolean, flag?: string): PayNetwork | null {
  const want = (flag || process.env.MILYPAY_NETWORK || "").toLowerCase();
  if (want === "base" || want === "eip155:8453" || want === "evm") return hasEvm ? "base" : null;
  if (want === "solana") return hasSolana ? "solana" : null;
  if (hasSolana) return "solana";
  if (hasEvm) return "base";
  return null;
}

type Req = { network: string; asset: string; amount: string; scheme: string; payTo?: string };

export function evmAddressesEqual(a?: string, b?: string): boolean {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

/** Thrown when the signing wallet is the same as the 402 payTo (the merchant fee wallet). */
export class PayerIsPayeeError extends Error {
  readonly payer: string;
  readonly payTo: string;
  constructor(payer: string, payTo: string) {
    super(
      `Refusing to pay: the payer ${payer} is the same as payTo ${payTo}. That is Milypay's Base fee wallet, not a customer wallet. Set MILYPAY_EVM_PRIVATE_KEY to a funded payer (for AUDM, the wallet that actually holds AUDM), not the receive address.`,
    );
    this.name = "PayerIsPayeeError";
    this.payer = payer;
    this.payTo = payTo;
  }
}

/**
 * Pick the Base accept for the preferred asset and enforce a per-call cap in whole
 * token units (default 50), so an 18-decimal AUDM amount is capped like a 6-decimal one.
 * `payer` is the signing address; we refuse when it equals payTo so a fee-wallet key
 * cannot be used to "pay" itself.
 */
export function selectBaseRequirement<T extends Req>(
  accepts: T[],
  preferredAsset = process.env.MILYPAY_ASSET || "USDC",
  maxUnits = 50,
  payer?: string,
): T {
  const base = accepts.filter(
    (r) => r.scheme === "exact" && (r.network === BASE_NETWORK || r.network === "base"),
  );
  if (!base.length) {
    throw new Error(
      `No Base (eip155:8453) payment option in this 402. Networks offered: ${[
        ...new Set(accepts.map((r) => r.network)),
      ].join(", ")}`,
    );
  }
  const want = preferredAsset.toUpperCase();
  const pick =
    base.find((r) => BASE_ASSETS[r.asset.toLowerCase()]?.symbol === want) ??
    base.find((r) => BASE_ASSETS[r.asset.toLowerCase()]?.symbol === "USDC") ??
    base[0]!;
  const meta = BASE_ASSETS[pick.asset.toLowerCase()];
  if (meta) {
    const cap = BigInt(atomicCap(maxUnits, meta.decimals));
    if (BigInt(pick.amount) > cap) {
      throw new Error(`Refusing to pay ${pick.amount} ${meta.symbol} atomic units (cap ${maxUnits} ${meta.symbol})`);
    }
  }
  if (payer && evmAddressesEqual(payer, pick.payTo)) {
    throw new PayerIsPayeeError(payer, pick.payTo as string);
  }
  return pick;
}

/** Whole-token cap -> atomic units at `decimals` (6 for USDC, 18 for AUDM). */
export function atomicCap(maxUnits: number, decimals: number): string {
  return ((BigInt(Math.round(maxUnits * 1_000_000)) * BigInt(10) ** BigInt(decimals)) / BigInt(1_000_000)).toString();
}

/** fetch that answers Milypay 402s by signing an x402 exact payment on Base. */
export function createBasePayFetch(
  wallet: EvmWallet,
  opts: { rpcUrl?: string; asset?: string; maxUnits?: number; fetchImpl?: typeof fetch } = {},
): typeof fetch {
  const rpcUrl = opts.rpcUrl || process.env.MILYPAY_BASE_RPC_URL || process.env.BASE_RPC_URL || BASE_RPC_DEFAULT;
  const client = new x402Client((_version, reqs) =>
    selectBaseRequirement(reqs as unknown as Req[], opts.asset, opts.maxUnits, wallet.address) as unknown as (typeof reqs)[number],
  ).register(BASE_NETWORK, new ExactEvmScheme(wallet.account, { rpcUrl }));
  // @x402/core only pays default assets (USDC) up to $1 unless told otherwise.
  // Allow-list USDC and AUDM explicitly, each capped at maxUnits whole tokens.
  const maxUnits = opts.maxUnits ?? 50;
  client.setSpendControls({
    allowedAssets: Object.entries(BASE_ASSETS).map(([asset, meta]) => ({
      network: BASE_NETWORK,
      asset,
      maxAmountPerPayment: atomicCap(maxUnits, meta.decimals),
    })),
  });
  return wrapFetchWithPayment(opts.fetchImpl ?? fetch, client) as typeof fetch;
}
