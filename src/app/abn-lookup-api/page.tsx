import { ApiLanding, apiMetadata } from "@/components/ApiLanding";

const props = {
  title: "ABN Lookup API Australia | Milypay",
  description:
    "Look up an Australian ABN or ACN: entity name, GST status and ABR details. Free demo, then pay per call over x402 on Solana or Base. No API key.",
  canonical: "/abn-lookup-api",
  h1: "ABN lookup API for Australian businesses",
  lede: `Milypay's ABN lookup API returns Australian business identity data from the Australian Business Register. Send an ABN or an ACN and get back the entity name, GST status and the other ABR fields an agent needs before it files, invoices, or onboards a counterpart. A name search is available when you do not already have the number.

Calls are pay-per-use over x402. There is no API key and no account to open. A free, throttled demo runs on milypay.xyz; paid traffic settles on Solana (AUDD, AUDM, dAUD, USDC, USDT) or Base (USDC, AUDM). Published paid prices in the live docs are $0.002 for a lookup and $0.004 for a name search.

The ABR remains the official source; Milypay is the pay-per-call API in front of it. Not a substitute for an ABR account where the law requires one.`,
  demoPath: "/au-business/abn/55695484756",
  paidPath: "/au-business/abn/55695484756",
  price: "0.002 lookup · 0.004 name search",
  source: "Australian Business Register (ABR)",
  moreDemos: [{ label: "Name search", path: "/au-business/search?name=milysec" }],
  sample: `{
  "abn": "55695484756",
  "abnStatus": "Active",
  "entityName": "MILYSEC PTY LTD",
  "entityType": "Australian Private Company",
  "gstRegistered": false,
  "state": "VIC",
  "postcode": "3000"
}`,
  related: [
    { href: "/company-data-api", label: "Australian company and business-name API" },
    { href: "/vs/abr", label: "Milypay vs the ABR" },
    { href: "/docs#business", label: "Business identity docs" },
    { href: "/bsb-api", label: "Australian BSB lookup API" },
  ],
};

export const metadata = apiMetadata(props);
export default function Page() {
  return <ApiLanding {...props} />;
}
