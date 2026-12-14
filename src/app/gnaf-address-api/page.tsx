import { ApiLanding, apiMetadata } from "@/components/ApiLanding";

const props = {
  title: "G-NAF Address API Australia | Milypay",
  description:
    "Validate, search and geocode Australian addresses against G-NAF. Free demo, then pay per call over x402. No API key.",
  canonical: "/gnaf-address-api",
  h1: "G-NAF address API for Australia",
  lede: `Milypay's address API validates, autocompletes and geocodes Australian addresses against G-NAF, the Geocoded National Address File. An agent can check that a string is a real Australian address, offer search suggestions as the user types, or turn a validated address into coordinates.

The three calls are /au-address/validate, /au-address/search and /au-address/geocode. They are pay-per-call over x402, with a free throttled demo and paid traffic on api.milypay.xyz, settled on Solana or Base. No API key is required.

It does not cover every private mailbox or informal locality that the official file leaves out.`,
  demoPath: "/au-address/validate?q=1%20Collins%20St%20Melbourne",
  paidPath: "/au-address/validate?q=1%20Collins%20St%20Melbourne",
  price: "0.004 / call",
  source: "Incorporates G-NAF (c) Geoscape Australia, open licence",
  moreDemos: [
    { label: "Geocode", path: "/au-address/geocode?q=1%20Collins%20St%20Melbourne" },
  ],
  sample: `{
  "query": "1 Collins St Melbourne",
  "valid": true,
  "state": "VIC"
}`,
  related: [
    { href: "/docs#address", label: "Address docs" },
    { href: "/docs#check", label: "Postcode and reverse geocode checks" },
    { href: "/abn-lookup-api", label: "ABN lookup API for Australian businesses" },
    { href: "/bsb-api", label: "Australian BSB lookup API" },
  ],
};

export const metadata = apiMetadata(props);
export default function Page() {
  return <ApiLanding {...props} />;
}
