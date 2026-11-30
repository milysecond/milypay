import { ApiLanding, apiMetadata } from "@/components/ApiLanding";
import { attributionFor } from "@/lib/company-attribution";

const props = {
  title: "ASIC company API | Milypay",
  description:
    "Australian company and business-name API: lookup by ACN or ABN, name search, deregistered companies, business names and change history. x402, no API key.",
  canonical: "/asic-company-api",
  h1: "ASIC company API",
  lede: "Australian company and business-name data by ACN, ABN or name: status, deregistration dates, former names, business names held and change history. Pay per call on x402. Free sample at /au-company/sample. Official extracts are a separate paid route (A$18 current, A$30 historical).",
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
    { href: "/abn-lookup-api", label: "ABN lookup API" },
    { href: "/docs#company-report", label: "Company extract docs" },
    { href: "/terms#data-licences", label: "Data licence and reuse terms" },
  ],
};

export const metadata = apiMetadata(props);
export default function Page() {
  return <ApiLanding {...props} />;
}
