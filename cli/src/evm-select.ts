// Pure Base-asset selection (no @x402 / viem). Safe to unit-test with node --test.

export const BASE_NETWORK = "eip155:8453";

/** Known Base assets: address (lowercase) -> symbol/decimals. */
export const BASE_ASSETS: Record<string, { symbol: string; decimals: number }> = {
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { symbol: "USDC", decimals: 6 },
  "0xeded6ae915b129b67a4ad49901518f2736427063": { symbol: "AUDM", decimals: 18 },
};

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
