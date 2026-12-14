import { ApiLanding, apiMetadata } from "@/components/ApiLanding";

const props = {
  title: "BSB Lookup API Australia | Milypay",
  description:
    "Validate or search an Australian BSB: bank, branch and state for any 6-digit code. Free demo, then pay per call over x402. No API key.",
  canonical: "/bsb-api",
  h1: "Australian BSB lookup API",
  lede: `A BSB is the six-digit code that identifies an Australian bank branch. Milypay's BSB API validates a code and returns the institution, branch and state, and it can search when you have a name rather than the number. The OpenAPI description attributes the data to AusPayNet.

Agents use this when they collect Australian bank details and need to check that a BSB is real before they attempt a transfer instruction. It only identifies the bank and branch. It does not move money, and it does not confirm that an account number is valid.

Calls are pay-per-call over x402, with a free demo and paid traffic on Solana or Base. Published paid prices in the live docs are $0.002 to validate a BSB and $0.004 to search. No API key is required.`,
  demoPath: "/au-bsb/032000",
  paidPath: "/au-bsb/032000",
  price: "0.002 validate · 0.004 search",
  source: "AusPayNet BSB directory",
  moreDemos: [{ label: "Search", path: "/au-bsb/search?q=collins" }],
  sample: `{
  "bsb": "032-000",
  "bank": "Westpac",
  "branch": "example",
  "state": "NSW"
}`,
  related: [
    { href: "/docs#bsb", label: "BSB docs" },
    { href: "/abn-lookup-api", label: "ABN lookup API for Australian businesses" },
    { href: "/gnaf-address-api", label: "G-NAF address API for Australia" },
  ],
};

export const metadata = apiMetadata(props);
export default function Page() {
  return <ApiLanding {...props} />;
}
