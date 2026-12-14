// Free ASIC / ABR company-data layer.
//
// Paid access stays OFF until COMPANY_DATA_LAYER_PAID=true.
// Do not set that variable until both of these are live:
//   1. API responses carry the ASIC or ABR attribution in src/lib/attribution.ts
//   2. https://milypay.xyz/terms publishes the same credits
// This change includes both, and still leaves the flag unset. Paid routes
// return "coming soon" on the api host until an operator sets the flag after
// those two are confirmed on the deployed site. Intended prices once enabled:
//   business-name search 0.004 AUD incl. GST
//   deregistered status    0.002 AUD incl. GST
//   change history         0.004 AUD incl. GST

export const COMPANY_LAYER_PRICES = {
  businessNames: "0.004",
  status: "0.002",
  history: "0.004",
} as const;

export type CompanyLayerAccess = "free" | "paid" | "withheld";

export function companyDataLayerPaidEnabled(flag: string | undefined = process.env.COMPANY_DATA_LAYER_PAID): boolean {
  return flag === "true";
}

export function companyLayerAccess(host: string, paidEnabled: boolean): CompanyLayerAccess {
  const name = host.toLowerCase().split(":")[0] || "";
  if (!name.startsWith("api.")) return "free";
  return paidEnabled ? "paid" : "withheld";
}
