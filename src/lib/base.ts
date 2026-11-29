// Base mainnet (eip155:8453) x402 rail for Milypay.
// No Next.js imports, so it is unit-tested directly (see x402-protocol.test.ts).
//
// Settlement goes through the same PayAI facilitator as Solana. PayAI lists
// x402 v2 `exact` on eip155:8453 with EIP-3009 and Permit2 transfer methods
// (GET https://facilitator.payai.network/supported).
//
// Assets (verified on-chain via eth_call, 2026-11-29):
//   USDC  0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913  6 dec  EIP-3009, EIP-712 "USD Coin" / "2"
//   AUDM  0xeDEd6ae915B129B67A4ad49901518F2736427063  18 dec no EIP-3009; EIP-2612 permit,
//         eip712Domain() = "Macropod" / "1" -> x402 exact via Permit2
//
// AUDM is 18 decimals on Base but 6 on Solana. Never copy a Solana amount.
// AUDD and bridged USDT on Base have neither EIP-3009 nor permit, so they are
// not advertised (first payment would need a gas-paid Permit2 approve).
//
// Config:
//   BASE_PAY_TO        EVM receive address on Base. Base accepts appear only when set.
//   BASE_NETWORK       default eip155:8453
//   BASE_USDC / BASE_AUDM  optional token address overrides ("" disables that asset)

export const BASE_CHAIN_ID = 8453;
export const BASE_MAINNET_CAIP2 = `eip155:${BASE_CHAIN_ID}`;
export const BASE_SEPOLIA_CAIP2 = "eip155:84532";
export const BASE_EXPLORER = "https://basescan.org";
export const BASE_SEPOLIA_EXPLORER = "https://sepolia.basescan.org";

export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const BASE_AUDM = "0xeDEd6ae915B129B67A4ad49901518F2736427063";

/** Canonical Uniswap Permit2 (same address on every EVM chain). */
export const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3";

export type BaseAssetConfig = {
  symbol: string;
  address: string;
  decimals: number;
  /** PaymentRequirements.extra: EIP-712 domain plus optional transfer method. */
  extra: Record<string, unknown>;
};

export function isEvmAddress(a: string | undefined | null): a is string {
  return typeof a === "string" && /^0x[a-fA-F0-9]{40}$/.test(a.trim());
}

export function basePayTo(env: Record<string, string | undefined> = process.env): string | null {
  const a = env.BASE_PAY_TO?.trim();
  return isEvmAddress(a) ? a : null;
}

export function baseEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return basePayTo(env) !== null;
}

export function baseNetwork(env: Record<string, string | undefined> = process.env): string {
  return env.BASE_NETWORK?.trim() || BASE_MAINNET_CAIP2;
}

function tokenOverride(value: string | undefined, fallback: string): string | null {
  if (value === undefined) return fallback;
  const v = value.trim();
  if (!v) return null; // explicit "" disables the asset
  return isEvmAddress(v) ? v : null;
}

/** Base settlement assets in advertise order (USDC gasless first, then AUD). */
export function baseAssets(env: Record<string, string | undefined> = process.env): BaseAssetConfig[] {
  const out: BaseAssetConfig[] = [];
  const usdc = tokenOverride(env.BASE_USDC, BASE_USDC);
  if (usdc) {
    out.push({
      symbol: "USDC",
      address: usdc,
      decimals: 6,
      extra: { name: "USD Coin", version: "2" },
    });
  }
  const audm = tokenOverride(env.BASE_AUDM, BASE_AUDM);
  if (audm) {
    out.push({
      symbol: "AUDM",
      address: audm,
      decimals: 18,
      extra: { name: "Macropod", version: "1", assetTransferMethod: "permit2" },
    });
  }
  return out;
}

export function isBaseNetwork(network: string): boolean {
  return (
    network === "base" ||
    network === "base-sepolia" ||
    network === BASE_MAINNET_CAIP2 ||
    network === BASE_SEPOLIA_CAIP2
  );
}

/** Explorer link for a settled tx; null when the network is not Base. */
export function baseExplorerTx(network: string, txHash: string): string | null {
  if (network === "base" || network === BASE_MAINNET_CAIP2) return `${BASE_EXPLORER}/tx/${txHash}`;
  if (network === "base-sepolia" || network === BASE_SEPOLIA_CAIP2) {
    return `${BASE_SEPOLIA_EXPLORER}/tx/${txHash}`;
  }
  return null;
}

const HEX_ADDRESS = "^0x[a-fA-F0-9]{40}$";
const UINT = "^[0-9]+$";

/**
 * `extensions.eip2612GasSponsoring` declaration for the 402 challenge.
 * Mirrors declareEip2612GasSponsoringExtension() from @x402/extensions 2.32.
 * When present, @x402/evm clients sign an EIP-2612 permit to Permit2 on the first
 * AUDM payment, and PayAI submits it, so a fresh wallet needs no ETH.
 * PayAI lists this extension in GET /supported.
 */
export function eip2612GasSponsoringExtension(): Record<string, unknown> {
  return {
    eip2612GasSponsoring: {
      info: {
        description: "The facilitator accepts EIP-2612 gasless Permit to `Permit2` canonical contract.",
        version: "1",
      },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          from: { type: "string", pattern: HEX_ADDRESS, description: "The address of the sender." },
          asset: { type: "string", pattern: HEX_ADDRESS, description: "The address of the ERC-20 token contract." },
          spender: { type: "string", pattern: HEX_ADDRESS, description: "The address of the spender (Canonical Permit2)." },
          amount: { type: "string", pattern: UINT, description: "The amount to approve (uint256). Typically MaxUint." },
          nonce: { type: "string", pattern: UINT, description: "The current nonce of the sender." },
          deadline: { type: "string", pattern: UINT, description: "The timestamp at which the signature expires." },
          signature: {
            type: "string",
            pattern: "^0x[a-fA-F0-9]+$",
            description: "The 65-byte concatenated signature (r, s, v) as a hex string.",
          },
          version: { type: "string", pattern: "^[0-9]+(\\.[0-9]+)*$", description: "Schema version identifier." },
        },
        required: ["from", "asset", "spender", "amount", "nonce", "deadline", "signature", "version"],
      },
    },
  };
}

/** True when any advertised Base asset settles via Permit2 (needs the sponsoring extension). */
export function baseNeedsPermit2Sponsoring(env: Record<string, string | undefined> = process.env): boolean {
  return baseEnabled(env) && baseAssets(env).some((a) => a.extra.assetTransferMethod === "permit2");
}
