/**
 * Retail prices for official Australian company / business-name / person extracts.
 *
 * Wholesale cost is from the signed Acceleon contract, Schedule 2 (ex GST, charged upfront):
 *   current company or business-name extract     A$12.00
 *   current and historical company or business-name extract  A$23.00
 *   person extract                               A$30.00
 *
 * Louise Young's 16 Nov 2026 email quoted person extracts at A$26.00. The signed
 * schedule says A$30.00. Retail below uses the signed A$30.00 figure until Acceleon confirms.
 *
 * Contract clause 9: prices exclude GST unless stated otherwise, so cash cost if GST
 * is charged and cannot be claimed is wholesale × 1.10 (A$13.20 / A$25.30 / A$33.00).
 *
 * Retail is wholesale + GST + about A$5, rounded to a whole dollar:
 *   A$18 / A$30 / A$38
 * That leaves about A$4.80 / A$4.70 / A$5.00 gross margin per extract if GST is paid
 * and not claimed, or about A$4.36 / A$4.27 / A$4.55 ex-GST if Milysec is GST-registered
 * and sells these figures as GST-inclusive. Facilitator or rail fees are not included.
 *
 * Do not label these "incl. GST" until GST registration is confirmed (Milysec's
 * registration status should be checked with a tax agent; see also PR #52).
 */
export const EXTRACT_RETAIL_AUD = {
  current: "18.00",
  historical: "30.00",
  person: "38.00",
} as const;

export type ExtractRetailType = keyof typeof EXTRACT_RETAIL_AUD;

/** Map /au-company-report `type` query (current | historical) to a retail price. */
export function retailExtractPrice(type?: string | null): string {
  const t = (type || "current").toLowerCase();
  if (t === "historical") return EXTRACT_RETAIL_AUD.historical;
  return EXTRACT_RETAIL_AUD.current;
}
