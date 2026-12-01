// Base mainnet (eip155:8453) x402 payments for the CLI and MCP server.
//
// Separate key from the Solana wallet: MILYPAY_EVM_PRIVATE_KEY (0x + 64 hex).
// Network choice: MILYPAY_NETWORK=base|solana. With only an EVM key the CLI pays on
// Base; with both keys Solana stays the default unless MILYPAY_NETWORK=base.
// Asset choice on Base: MILYPAY_ASSET=USDC|AUDM (default USDC, gasless EIP-3009).
// AUDM uses Permit2; the first payment signs a gasless EIP-2612 permit, which needs
// chain reads: MILYPAY_BASE_RPC_URL (default https://mainnet.base.org).

import { x402Client } from "@x402/core/client";
import { ExactEvmScheme } from "@x402/evm";
import { wrapFetchWithPayment } from "@x402/fetch";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import {
  BASE_ASSETS,
  BASE_NETWORK,
  atomicCap,
  selectBaseRequirement,
} from "./evm-select.js";

export {
  BASE_ASSETS,
  BASE_NETWORK,
  PayerIsPayeeError,
  atomicCap,
  choosePayNetwork,
  evmAddressesEqual,
  selectBaseRequirement,
  type PayNetwork,
} from "./evm-select.js";

export const BASE_RPC_DEFAULT = "https://mainnet.base.org";

const ENV_KEYS = ["MILYPAY_EVM_PRIVATE_KEY", "EVM_PRIVATE_KEY"] as const;

export type EvmWallet = { address: string; account: PrivateKeyAccount; source: string };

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

type Req = { network: string; asset: string; amount: string; scheme: string; payTo?: string };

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
