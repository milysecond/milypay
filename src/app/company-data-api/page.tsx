import { ApiLanding, apiMetadata } from "@/components/ApiLanding";
import { attributionFor } from "@/lib/company-attribution";

const props = {
  title: "Australian Company Data API | Milypay",
  description:
    "Look up an Australian company by ACN or ABN, search names, find deregistered companies and business names. Pay per call over x402. No API key.",
  canonical: "/company-data-api",
  h1: "Australian company and business-name API",
  lede: `The Australian company API looks up a company by ACN or ABN and searches current and former names. A match can include status, deregistration date, former names, associated business names and change history. Separate endpoints search deregistered companies, search Australian business names, and list the business names held by an ABN.

This is company and business-name data for agents and apps that need to identify an Australian entity before they transact. It is not the official company extract (directors, office and share capital), which is a different product on the official extract API.

Access is pay-per-call over x402, with no API key. A free catalogue and sample responses are published at /au-company and /au-company/sample. Published paid prices in the live docs are $0.002 for a lookup and $0.004 for name search, including business-name search. Settlement is on Solana and Base. Reuse of the data is subject to the licence terms on milypay.xyz/terms#data-licences.

CLI and MCP entry points, including npx milypay company, deregistered and business-names, are linked from the company docs rather than reproduced here.`,
  demoPath: "/au-company/acn/004028077",
  paidPath: "/au-company/acn/004028077",
  price: "0.002 lookup · 0.004 search · extract extra",
  source: attributionFor("companies") + " " + attributionFor("business_names"),
  sample: `{
  "acn": "004028077",
  "abn": "49004028077",
  "name": "BHP GROUP LIMITED",
  "status": "Registered",
  "deregistered": false,
  "formerNames": ["BHP BILLITON LIMITED", "BHP LIMITED", "THE BROKEN HILL PROPRIETARY COMPANY LIMITED"],
  "currentNameStartDate": "2018-11-19",
  "attribution": "Contains data from the ASIC Company Dataset, ..."
}`,
  related: [
    { href: "/abn-lookup-api", label: "ABN lookup API for Australian businesses" },
    { href: "/docs#company", label: "Company docs, CLI and MCP" },
    { href: "/docs#company-report", label: "Company extract docs" },
    { href: "/terms#data-licences", label: "Data licence and reuse terms" },
  ],
};

export const metadata = apiMetadata(props);
export default function Page() {
  return <ApiLanding {...props} />;
}
