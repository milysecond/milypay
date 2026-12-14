// Fixed-point helpers for GST amounts. Scale 8: 1 unit = 0.00000001 AUD.
// Avoid binary floats. GST is 1/11 of a GST-inclusive amount.

export const AUD_SCALE = 8;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);
const ELEVEN = BigInt(11);

export function audScale(): bigint {
  return TEN ** BigInt(AUD_SCALE);
}

export function zero(): bigint {
  return ZERO;
}

export function eleven(): bigint {
  return ELEVEN;
}

export function parseDecimal(input: string, scale = AUD_SCALE): bigint {
  const s = input.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`invalid decimal: ${input}`);
  const [whole, frac = ""] = s.split(".");
  const digits = (frac + "0".repeat(scale)).slice(0, scale);
  const extra = frac.length > scale ? frac[scale]! : "0";
  let value = BigInt(whole || "0") * (TEN ** BigInt(scale)) + BigInt(digits || "0");
  if (extra >= "5") value += ONE;
  return value;
}

export function formatDecimal(value: bigint, scale = AUD_SCALE): string {
  const neg = value < ZERO;
  const v = neg ? -value : value;
  const base = TEN ** BigInt(scale);
  const whole = v / base;
  const frac = (v % base).toString().padStart(scale, "0").replace(/0+$/, "");
  const body = frac ? `${whole.toString()}.${frac}` : whole.toString();
  return neg ? `-${body}` : body;
}

/** Round half away from zero. */
export function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator === ZERO) throw new Error("division by zero");
  const neg = (numerator < ZERO) !== (denominator < ZERO);
  const n = numerator < ZERO ? -numerator : numerator;
  const d = denominator < ZERO ? -denominator : denominator;
  const q = (n + d / TWO) / d;
  return neg ? -q : q;
}
