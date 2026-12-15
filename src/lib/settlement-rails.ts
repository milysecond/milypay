// Shared list of x402 rails advertised in 402 accepts[].
// Used by the payment gate (src/lib/x402.ts) and by marketing pages so the
// service table cannot drift from the live challenge.
//
// Solana is advertised when PAY_TO_WALLET is set.
// Base (eip155:8453) is advertised when BASE_PAY_TO is a valid 0x address.
// Tempo is advertised only when TEMPO_X402=true and TEMPO_PAY_TO is set.
// Arc testnet USDC is advertised only when ARC_X402=true and Circle auth is set.
//
// Production pay-to values live in wrangler.jsonc. The marketing site uses
// those as defaults so a static `next build` still matches production when
// Worker env is not injected at compile time.

import { arcAssets, arcEnabled, arcNetwork } from "./arc.ts";
import { baseAssets, baseEnabled, baseNetwork } from "./base.ts";
import { TEMPO_PATHUSD, TEMPO_USDC_E } from "./tempo.ts";

export const SOLANA_MAINNET_CAIP2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";

/** Same order the 402 gate advertises Solana accepts (pay.sh-friendly USDC/USDT first). */
export const SOLANA_ASSET_DEFAULTS = [
  { envKey: "USDC_MINT", symbol: "USDC", decimals: 6, defaultMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  { envKey: "USDT_MINT", symbol: "USDT", decimals: 6, defaultMint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  { envKey: "AUDD_MINT", symbol: "AUDD", decimals: 6, defaultMint: "AUDDttiEpCydTm7joUMbYddm72jAWXZnCpPZtDoxqBSw" },
  { envKey: "AUDM_MINT", symbol: "AUDM", decimals: 6, defaultMint: "CiYXBwHPrdNkMtxR8YEWKv78K6bQjFoEWhPQrZqEmubi" },
  { envKey: "DAUD_MINT", symbol: "dAUD", decimals: 9, defaultMint: "F7FiKutfrMMXd8Zw5ysZsfx5v4aBHffWc4EhRZE8NHiF" },
] as const;

export type SolanaAsset = { symbol: string; mint: string; decimals: number };

export function solanaNetwork(env: Record<string, string | undefined> = process.env): string {
  return env.X402_NETWORK?.trim() || SOLANA_MAINNET_CAIP2;
}

export function solanaPayTo(env: Record<string, string | undefined> = process.env): string | null {
  const a = env.PAY_TO_WALLET?.trim();
  return a ? a : null;
}

/** Solana settlement assets in 402 advertise order. An empty mint override drops the asset. */
export function solanaAssets(env: Record<string, string | undefined> = process.env): SolanaAsset[] {
  const out: SolanaAsset[] = [];
  for (const a of SOLANA_ASSET_DEFAULTS) {
    const override = env[a.envKey];
    const mint = override === undefined ? a.defaultMint : override.trim();
    if (!mint) continue;
    out.push({ symbol: a.symbol, mint, decimals: a.decimals });
  }
  return out;
}

export type SettlementRailId = "solana" | "base" | "arc" | "tempo";

export type SettlementRail = {
  id: SettlementRailId;
  label: string;
  network: string;
  assets: string[];
};

function tempoOn(env: Record<string, string | undefined>): boolean {
  const payTo = env.TEMPO_PAY_TO?.trim();
  return env.TEMPO_X402 === "true" && Boolean(payTo && /^0x[a-fA-F0-9]{40}$/.test(payTo));
}

/**
 * Rails that `acceptedAssets()` in x402.ts will put on a 402 challenge
 * for the given env. No per-route override exists today: every paid
 * `withX402` handler advertises this same list at the route's human price.
 */
export function advertisedRails(env: Record<string, string | undefined> = process.env): SettlementRail[] {
  const rails: SettlementRail[] = [];

  if (solanaPayTo(env)) {
    rails.push({
      id: "solana",
      label: "Solana",
      network: solanaNetwork(env),
      assets: solanaAssets(env).map((a) => a.symbol),
    });
  }

  if (baseEnabled(env)) {
    rails.push({
      id: "base",
      label: "Base",
      network: baseNetwork(env),
      assets: baseAssets(env).map((a) => a.symbol),
    });
  }

  if (arcEnabled(env)) {
    const assets = arcAssets(env).map((a) => a.symbol);
    if (assets.length) {
      rails.push({
        id: "arc",
        label: "Arc testnet",
        network: arcNetwork(env),
        assets,
      });
    }
  }

  if (tempoOn(env)) {
    const pathUsd = env.TEMPO_PATHUSD?.trim() || TEMPO_PATHUSD;
    const usdcE = env.TEMPO_USDC?.trim() || TEMPO_USDC_E;
    const assets: string[] = [];
    if (pathUsd) assets.push("pathUSD");
    if (usdcE) assets.push("USDC.e");
    rails.push({
      id: "tempo",
      label: "Tempo",
      network: env.TEMPO_NETWORK?.trim() || "eip155:4217",
      assets,
    });
  }

  return rails;
}

/** Production pay-tos from wrangler.jsonc. Used by the marketing site. */
export const SITE_SETTLEMENT_ENV: Record<string, string> = {
  PAY_TO_WALLET: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
  BASE_PAY_TO: "0xCf7a926337018317F782916e82CAC1139d0dc3B5",
  X402_NETWORK: SOLANA_MAINNET_CAIP2,
};

/** Rails shown on milypay.xyz. Merges live Worker env over production defaults. */
export function siteAdvertisedRails(env: Record<string, string | undefined> = process.env): SettlementRail[] {
  return advertisedRails({ ...SITE_SETTLEMENT_ENV, ...env });
}
