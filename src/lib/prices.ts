// Fixed human prices charged by withX402 and copied into discovery catalogues.
// The digits exist only in this file. Everywhere else uses a field on PRICE
// (or VARIABLE_PRICE for a quote). price-catalog.test.ts checks the copies.

import { audPrice, type AudPrice } from "./money.ts";

/** Register/renew charges. The route parses the quote with audPrice. */
export const VARIABLE_PRICE = "variable" as const;

export type CataloguePrice = AudPrice | typeof VARIABLE_PRICE;

export const PRICE = {
  businessAbn: audPrice("0.002"),
  businessAcn: audPrice("0.002"),
  businessSearch: audPrice("0.004"),
  companyLookup: audPrice("0.002"),
  companySearch: audPrice("0.004"),
  free: audPrice("0"),
  extractSearch: audPrice("0.005"),
  extractDetails: audPrice("0.005"),
  extractCurrent: audPrice("0.10"),
  extractHistorical: audPrice("0.20"),
  companyReport: audPrice("12.00"),
  address: audPrice("0.004"),
  superAbn: audPrice("0.002"),
  weather: audPrice("0.001"),
  postage: audPrice("0.002"),
  bsb: audPrice("0.002"),
  bsbSearch: audPrice("0.004"),
  absDataflows: audPrice("0.002"),
  absDataflow: audPrice("0.002"),
  absData: audPrice("0.005"),
  absCpi: audPrice("0.003"),
  energy: audPrice("0.001"),
  energyNem: audPrice("0.002"),
  energyNemRegion: audPrice("0.002"),
  energyNotices: audPrice("0.002"),
  domains: audPrice("0.001"),
  domainsCheck: audPrice("0.01"),
  domainsQuote: audPrice("0.01"),
  plates: audPrice("0.001"),
  platesCheck: audPrice("0.01"),
  platesCheckAll: audPrice("0.05"),
  rides: audPrice("0.001"),
  ridesQuote: audPrice("0.01"),
  ridesEta: audPrice("0.01"),
  ridesProducts: audPrice("0.005"),
  phone: audPrice("0.05"),
  check: audPrice("0.001"),
  checkPostcode: audPrice("0.01"),
  checkReverse: audPrice("0.01"),
  checkSuburb: audPrice("0.005"),
  checkActivity: audPrice("0.005"),
  checkCompanyName: audPrice("0.01"),
  checkBusinessName: audPrice("0.01"),
  checkSanctions: audPrice("0.03"),
  checkDirectorId: audPrice("0.01"),
  checkTfn: audPrice("0.01"),
  checkEmail: audPrice("0.01"),
  transitRegions: audPrice("0.001"),
  transitLive: audPrice("0.003"),
  transitStatus: audPrice("0.002"),
  // Charged today, absent from the public manifest (pre-existing).
  markets: audPrice("0.2"),
  tracking: audPrice("0.002"),
  doma: audPrice("0.001"),
  domaCheck: audPrice("0.01"),
  domaQuote: audPrice("0.01"),
  domaOrder: audPrice("0.005"),
  domaEmailInit: audPrice("0.01"),
  domaEmailComplete: audPrice("0.01"),
} as const satisfies Record<string, AudPrice>;
