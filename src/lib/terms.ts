// Milypay terms of use, including the open-data licence section required before the
// company and business-name routes accept payment. Rendered at /terms (HTML) and served
// as markdown to agents. Keep the attribution lines in sync with src/lib/company-data.ts.

import { attributionFor } from "./company-attribution";

export const TERMS_UPDATED = "30 November 2026";

export const MD_TERMS = `# Terms of use — Milypay

**Last updated:** ${TERMS_UPDATED}

Milypay is operated by Milysec Pty Ltd (ACN 695 484 756). These terms apply to milypay.xyz, api.milypay.xyz, and the Milypay CLI, MCP server and SDK. When you call a paid endpoint, you accept these terms.

## Paid calls

- Each paid endpoint states its price in the HTTP 402 response before you pay. Prices are Australian dollars inclusive of GST. The same human amount applies to USDC, USDT and the AUD stablecoins.
- You pay for our service: finding, formatting and delivering the data. You do not buy a licence to the underlying data. Where the data is open-licensed, your right to reuse it comes from that licence (see Data licences below).
- We do not settle a payment when we return an error. Bad input, such as an invalid ACN or ABN checksum or an empty query, is rejected before we ask for payment.
- Payments settle on public blockchains and are final. If a paid call fails after settlement, email gm@milysec.com with the transaction signature.

## Accuracy and liability

- Register data comes from weekly snapshots. It is not real time and can be out of date. Check the official register before you rely on a record for a legal, financial or credit decision.
- Data is supplied "as is". It is not legal, financial or credit advice.
- Nothing in these terms excludes rights you have under the Australian Consumer Law that cannot be excluded. Otherwise, to the extent the law allows, our liability for a paid call is limited to supplying the call again or refunding its price.

## Acceptable use

- Do not use Milypay for anything unlawful, including unsolicited marketing or misuse of personal information.
- Do not try to bypass payment, overload the service, or work around rate limits.

## Data licences {#data-licences}

### Australian company and business-name data

**Applies to:** /au-company, /au-company/sample, /au-company/acn/{acn}, /au-company/abn/{abn}, /au-company/search, /au-company/deregistered, /au-company/business-names/search, /au-business-names/{abn}, and the register block in /au-business/abn/{abn}.

**Source:** the ASIC Company Dataset (https://data.gov.au/data/dataset/asic-companies) and the ASIC Business Names Dataset (https://data.gov.au/data/dataset/asic-business-names), published by the Australian Securities and Investments Commission (ASIC) under the Creative Commons Attribution 3.0 Australia licence, CC BY 3.0 AU (https://creativecommons.org/licenses/by/3.0/au/legalcode).

**What the licence permits:** you may copy, share, display and adapt the data, and use it for commercial purposes, including in products and services that you sell. You do not need to ask ASIC for permission. You must meet the attribution and notice conditions below.

**What Milypay changes:** we convert dates to ISO format, expand register codes into words, combine the two datasets, add change history computed from weekly snapshots, and filter and rank search results. The data values themselves come from ASIC.

**The credit we give:** every response that contains this data has an attribution field with this text, and a licence field with the licence name, licence link, dataset titles, dataset links and the data date.

> ${attributionFor("companies")}

> ${attributionFor("business_names")}

**What you must do when you reuse the data:**

- Credit the source. When you show, publish or pass on the data, or anything made from it, name ASIC as the source, give the dataset title, link to the dataset page and name the licence with its link. Do this in a way that suits your medium. You can copy the attribution field from our response as is.
- Say what you changed. If you modify or combine the data, say so, for example "Derived from the ASIC Company Dataset".
- Include the licence. Include the licence link with the data you pass on. Keep any licence and disclaimer notices intact.
- Do not suggest endorsement. Do not say or imply that ASIC, or Milypay, endorses you or your product, or that you have a connection with ASIC.
- Do not restrict others. Do not add terms or technical measures that stop the people you give the data to from using the rights that the licence gives them.
- Remove the credit on request. If ASIC asks you to remove its credit from a work that you made from the data, remove it as far as practicable.
- Follow other laws. The licence covers copyright only. Some records contain the names of individuals. Laws such as the Privacy Act 1988 (Cth) and the Spam Act 2003 (Cth) can apply to how you use them.

**What our terms do not do:** these terms do not restrict the rights that CC BY 3.0 AU gives you in data that you have received from Milypay. Our price is for access to the service, not for the data licence.

**No warranty from ASIC:** ASIC supplies the data without warranties, as set out in clause 5 of the licence. ASIC does not endorse Milypay.

### Other data

Other endpoints use data under their own licences or terms. Where a licence requires a notice, the endpoint response includes it.

## Changes

We may update these terms. The date at the top shows the latest version. The terms that applied when you made a call apply to that call.

## Contact

gm@milysec.com
`;
