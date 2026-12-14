import { valuePayment } from "./gst-ledger.ts";
import { parseTillFields, type TillFields } from "./till-fields.ts";

export {
  TILL_HOST,
  TILL_MAX_AUD,
  parseTillAmount,
  tillEnabled,
  tillPageUrl,
} from "./till-fields.ts";

export interface TillSale extends TillFields {
  /** GST component of the inclusive amount, from the existing valuation. */
  gst: string;
}

export type TillParse =
  | { ok: true; sale: TillSale }
  | { ok: false; error: string };

/** Validate a till sale and value its GST with the existing AUD-pegged valuation. */
export function parseTillQuery(
  params: URLSearchParams,
  env: { venueId?: string } = { venueId: process.env.TILL_VENUE_ID },
): TillParse {
  const parsed = parseTillFields(params, env);
  if (!parsed.ok) return parsed;
  const priced = valuePayment({ symbol: "AUDM", sourceAmount: parsed.sale.amount });
  return { ok: true, sale: { ...parsed.sale, gst: priced.gstComponent ?? "0" } };
}
