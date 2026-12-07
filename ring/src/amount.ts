// Human payment amounts for x402 and Rings.
// This file is the only human-to-atomic conversion in the repo.
// Callers outside src/lib/prices.ts, src/lib/domains.ts, and src/lib/doma.ts
// take an AudPrice; they do not parse strings themselves.

declare const audPriceBrand: unique symbol;

/**
 * A non-negative decimal human amount, exactly as advertised and charged
 * ("0.002", "12.00", "0.2"). Not atomic units, not a currency symbol.
 */
export type AudPrice = string & { readonly [audPriceBrand]: true };

const HUMAN_AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;

export function audPrice(raw: string): AudPrice {
  if (typeof raw !== "string" || !HUMAN_AMOUNT.test(raw)) {
    throw new Error(
      `Invalid human price ${JSON.stringify(raw)}. Use audPrice("0.002") and store fixed prices on PRICE in src/lib/prices.ts. ` +
        `A human price is a non-negative decimal with no sign, no leading zeros, and at most 18 fractional digits. ` +
        `Do not pass atomic units, "$", commas, blank space, or scientific notation. ` +
        `Extra digits past a token's decimals are truncated by atomicString; they are not rounded.`,
    );
  }
  return raw as AudPrice;
}

/** Atomic units as a decimal string. Digits past `decimals` are truncated, never rounded up. */
export function atomicString(human: AudPrice, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(
      `Invalid token decimals ${String(decimals)}. Pass a non-negative integer: 6 for USDC, USDT, AUDD, and Solana AUDM; 9 for dAUD; 18 for Base AUDM.`,
    );
  }
  const [whole, frac = ""] = human.split(".");
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const base = BigInt(10) ** BigInt(decimals);
  return (BigInt(whole || "0") * base + BigInt(fracPadded || "0")).toString();
}

export function atomicBigInt(human: AudPrice, decimals: number): bigint {
  return BigInt(atomicString(human, decimals));
}
