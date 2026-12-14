/** Demo cap for one sale. Amounts above this are refused. */
export const TILL_MAX_AUD = 500;

/** Hostname bound for the venue till. milypay.com is not a zone on this account. */
export const TILL_HOST = "coe.milypay.xyz";

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

export function tillEnabled(flag: string | undefined = process.env.TILL_ENABLED): boolean {
  return flag === "true";
}

export interface TillFields {
  amount: string;
  till: string;
  ref: string;
  venue: string;
  description: string;
}

export type TillFieldParse =
  | { ok: true; sale: TillFields }
  | { ok: false; error: string };

function field(params: URLSearchParams, key: string): string {
  return (params.get(key) || "").trim();
}

export type AmountParse = { ok: true; amount: string } | { ok: false; error: string };

/** Decimal AUD string: greater than 0, at most 2 places, at most {@link TILL_MAX_AUD}. */
export function parseTillAmount(raw: string): AmountParse {
  if (!raw) return { ok: false, error: "amount is required" };
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) {
    return { ok: false, error: "amount must be AUD with at most 2 decimal places" };
  }
  const [whole, frac = ""] = raw.split(".");
  if (whole.length > 1 && whole.startsWith("0")) {
    return { ok: false, error: "amount must be AUD with at most 2 decimal places" };
  }
  const amount = `${Number(whole)}.${(frac + "00").slice(0, 2)}`;
  const value = Number(amount);
  if (!(value > 0) || value > TILL_MAX_AUD) {
    return { ok: false, error: `amount must be greater than 0 and at most ${TILL_MAX_AUD} AUD` };
  }
  return { ok: true, amount };
}

function parseId(raw: string, name: string): { ok: true; value: string } | { ok: false; error: string } {
  if (!raw) return { ok: false, error: `${name} is required` };
  if (!ID_RE.test(raw)) {
    return { ok: false, error: `${name} must be 1-32 letters, digits, hyphens or underscores` };
  }
  return { ok: true, value: raw };
}

export function parseTillFields(
  params: URLSearchParams,
  env: { venueId?: string } = { venueId: process.env.TILL_VENUE_ID },
): TillFieldParse {
  const amount = parseTillAmount(field(params, "amount"));
  if (!amount.ok) return amount;
  const till = parseId(field(params, "till"), "till");
  if (!till.ok) return till;
  const ref = parseId(field(params, "ref"), "ref");
  if (!ref.ok) return ref;
  const venueRaw = field(params, "venue") || (env.venueId || "").trim() || "coe";
  const venue = parseId(venueRaw, "venue");
  if (!venue.ok) return venue;
  return {
    ok: true,
    sale: {
      amount: amount.amount,
      till: till.value,
      ref: ref.value,
      venue: venue.value,
      description: `Till ${venue.value} ${till.value} ref ${ref.value}`,
    },
  };
}

/** HTTPS URL of this page carrying the sale. The QR encodes this, not a transfer request. */
export function tillPageUrl(origin: string, sale: Pick<TillFields, "amount" | "till" | "ref" | "venue">): string {
  const base = origin.replace(/\/$/, "");
  const url = new URL(`${base}/`);
  url.searchParams.set("amount", sale.amount);
  url.searchParams.set("till", sale.till);
  url.searchParams.set("ref", sale.ref);
  url.searchParams.set("venue", sale.venue);
  return url.toString();
}
