import { MD_TERMS } from "./terms";
/**
 * Markdown bodies for Accept: text/markdown negotiation (acceptmarkdown.com / is-agentic).
 */

export const MD_404 = `---
title: "404 Not Found - milypay.xyz"
description: "The requested path does not exist on milypay.xyz. Links to agent docs, OpenAPI, and discovery files."
---

# 404 Not Found — milypay.xyz

This path does not exist on Milypay.

## Where to look next

- [Home](https://milypay.xyz/)
- [Agents guide](https://milypay.xyz/agents.md)
- [llms.txt](https://milypay.xyz/llms.txt)
- [OpenAPI](https://milypay.xyz/openapi.json)
- [x402 catalogue](https://milypay.xyz/.well-known/x402)
- [API catalog](https://milypay.xyz/.well-known/api-catalog)
- [Sitemap](https://milypay.xyz/sitemap.xml)
- [Docs](https://milypay.xyz/docs)
- [MCP](https://milypay.xyz/mcp)
- [Contact](https://milypay.xyz/contact)

Paid data lives on \`https://api.milypay.xyz\` and returns HTTP 402 (not 404) when payment is required.
`;

export const MD_HOME = `---
title: "Milypay"
description: "Milypay is pay-per-call Australian data for AI agents over x402 on Solana and Base: ABN, company and business-name data, addresses, BSB, ABS, transit, energy, and more."
---

# Milypay

Milypay is the x402 service provider for the Australian market. AI agents get pay-per-call access to Australian data (ABN, company and business-name data, G-NAF, ABS, transit, energy, and more) settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM). No API keys, no signup. A Milysec company.

## When to use Milypay

- You need **Australian business, company, address, super, weather, BSB, postage, ABS stats, transit, or NEM energy** data in an agent loop
- You want **pay-per-call** instead of API keys and monthly plans
- You speak **HTTP 402 / x402**, CLI, SDK, or MCP

## Start here

- Agents: https://milypay.xyz/agents.md
- OpenAPI: https://milypay.xyz/openapi.json
- x402: https://milypay.xyz/.well-known/x402
- Demo API: \`curl https://milypay.xyz/api/au-business/abn/55695484756\`
- CLI: \`npx milypay abn 55695484756\`
- MCP: \`https://milypay.xyz/api/mcp\` (hosted) or \`npx -y milypay mcp\` (stdio)

## Site map

- /docs · /quickstart · /demo · /stables · /protocols · /lazorkit · /fund · /dashboard · /about · /contact · /privacy · /terms · /pricing · /mcp
`;

export const MD_ABOUT = `---
title: "About Milypay"
description: "Who builds Milypay, which Australian data it serves to AI agents over x402, and how to contact Milysec."
---

# About Milypay

Milypay is built by **Milysec** for AI agents that need Australian public and commercial data without signing up for traditional API keys.

We expose ABR business identity, Australian company and business-name data, G-NAF addresses, super funds, weather, postage rates, AusPayNet BSBs, ABS statistics, GTFS-RT transit, and AEMO NEM electricity over the open **x402** payment protocol on Solana and Base.

## Who it is for

- Autonomous agents and LLM tool-runners
- Developers building AU fintech, compliance, logistics, or research agents
- Platforms that want AUD-native micropayments (AUDD and other AUD stables) plus USDC/USDT

## Company

- Product: https://milypay.xyz
- Parent: https://milysec.com
- Contact: https://milypay.xyz/contact · gm@milysec.com

Milypay does not replace government sources; it packages them for agent-native payment and discovery.
`;

export const MD_PRIVACY = `---
title: "Privacy - Milypay"
description: "How Milypay handles request data, on-chain x402 payments, and personal information."
---

# Privacy — Milypay

**Last updated:** 2026-08-22

Milypay (operated by Milysec) provides pay-per-call APIs. We minimize personal data.

## What we process

- **API requests:** path, query parameters you send, timestamps, response status. Do not send secrets or unnecessary personal information in query strings.
- **Payments:** on-chain settlement via x402 on Solana or Base (public ledger). We do not store card numbers.
- **Website analytics:** aggregate traffic analytics on milypay.xyz. One provider is cookieless and collects no personal data.
- **Contact form:** name, email, and message if you submit /contact.
- **Wallet funding:** if you use /fund, the funding service processes KYC under its privacy policy; Milypay only starts a session.

## What we do not do

- We do not sell personal data.
- We do not require accounts for core API access.
- We do not use API query contents for advertising profiles.

## Retention

Server logs are retained for operations and abuse prevention for a limited period. On-chain payments remain on the chosen chain (Solana or Base) permanently.

## Your choices

- Prefer the free demo host with rate limits, or paid API with a wallet you control.
- Contact gm@milysec.com for privacy requests.

## Contact

Milysec / Milypay — https://milypay.xyz/contact — gm@milysec.com
`;

export const MD_CONTACT = `---
title: "Contact Milypay"
description: "How to contact Milypay and Milysec, including requests to list an Australian API."
---

# Contact Milypay

Talk to the Milypay team about listing an Australian API, integrating AUD stablecoins, agent payments on x402, or partnership.

- Form: https://milypay.xyz/contact
- Email: gm@milysec.com
- Parent company: https://milysec.com
- Agents docs: https://milypay.xyz/agents.md
- Status: https://milypay.xyz/status

We read every message. For technical integration, include your use case (agent framework, expected volume, endpoints).
`;

export const MD_PROTOCOLS = `---
title: "Milypay protocols"
description: "Payment and integration protocols Milypay supports: x402 on Solana and Base, MCP, CLI, SDK, and HTTP discovery."
---

# Milypay protocols

Every open protocol Milypay supports. HTML: https://milypay.xyz/protocols

| Protocol | Status | How |
| --- | --- | --- |
| x402 v2 (Solana) | Live, default | Unpaid GET on https://api.milypay.xyz returns 402 + base64 \`PAYMENT-REQUIRED\`. Scheme \`exact\`, network \`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp\`. Retry with \`PAYMENT-SIGNATURE\` (v2) or \`X-PAYMENT\` (v1). x402 facilitator verifies/settles; \`extra.feePayer\` = the facilitator's sponsored fee payer (from /supported). |
| x402 v2 (Base) | Live | Same 402 also lists USDC and AUDM on Base mainnet \`eip155:8453\`, same human price. |
| Settlement assets | Live | Same human price offered in AUDD, AUDM, dAUD, USDC and USDT on Solana, and USDC and AUDM on Base; wallet picks. |
| MPP (Tempo) | Live, opt-in | \`?rail=mpp\` or \`X-Payment-Rail: mpp\` or \`Authorization: Payment\` -> \`WWW-Authenticate: Payment\` method=tempo intent=charge, pathUSD on eip155:4217. x402-on-Tempo not enabled. |
| MCP | Live | \`npx -y milypay mcp\` (MILYPAY_HOST=demo, or api + MILYPAY_PRIVATE_KEY) |
| CLI | Live | \`npx milypay abn 55695484756\` · \`npx milypay --api ...\` |
| SDK | Live | \`npm i milypay-sdk\` |
| HTTP + OpenAPI 3.1 | Live | https://milypay.xyz/openapi.json · demo https://milypay.xyz/api/* · paid https://api.milypay.xyz |
| Discovery | Live | /agents.md · /llms.txt · /llms-full.txt · /.well-known/x402 · /.well-known/api-catalog |
| x402 Bazaar extension | Live | \`extensions.bazaar\` + resource serviceName/tags/iconUrl on every 402 |

## Solana.ai

Solana.ai (https://solana.ai) is the Solana Foundation's site for AI on Solana. Milypay uses the pay-per-call x402 pattern, settled on Solana and Base. Milypay is independent and is not listed on or endorsed by solana.ai.
`;

export const MD_LAZORKIT = `---
title: "LazorKit and Milypay"
description: "How LazorKit wallet authentication and permissions fit alongside Milypay pay-per-call Australian data."
---

# LazorKit and Milypay

HTML: https://milypay.xyz/lazorkit

**Milypay settles what LazorKit authorizes.** Biometrics in, scoped spend out, auditable on-chain. LazorKit is the authentication and permission layer Milypay sits on top of. Once a payment is authorized, Milypay settles it for Australian data over x402.

This is architecture and positioning, not a claim that milypay.xyz already ships a LazorKit wallet integration. The live app settles on Solana or Base. A LazorKit wallet is not wired into production today.

## What LazorKit is

Open-source Solana passkey smart-wallet infrastructure (MIT). Users authenticate with Face ID, Touch ID or Windows Hello. Official docs call it an execution layer: authentication, permission enforcement, fee routing and transaction submission. The Milypay founder helped co-build it and ship protocol v1 to mainnet. It is not a finished product he personally guarantees.

- Site: https://www.lazorkit.com/
- Docs: https://docs.lazorkit.com/
- GitHub: https://github.com/lazor-kit
- License: MIT

## Status (checked 23 November 2026, Australia/Melbourne)

- Protocol v1 is live on Solana mainnet (program LazorjRF…). The public monorepo still says "Pre-audit. Do not use in production."
- Protocol v2 was audited by Accretion in a Solana Foundation engagement (report A26SFR1, February 2026; the project reports all 17 findings remediated). v2 is live on devnet. The v2 mainnet program (LazorFroi…) was not deployed as of 23 November 2026.
- Official protocol dashboard, all-time mainnet v1, complete through 23 November 2026, 8:46am Australia/Melbourne: 450 wallets created (425 passkey), 3,974 transactions (3,942 successful). https://lazorkit-protocol-dashboard.vercel.app
- Marketing figures on lazorkit.com were not used because they do not match the dashboard.

## Features

- Passkey auth (Face ID, Touch ID, Windows Hello)
- Gasless transactions via a Kora paymaster
- Session keys with on-chain spending limits
- Roles in protocol v2: Owner, Admin, and Delegate (SDK name: Spender). v1 did not check rank on Execute.
- Scoped delegation for AI agents (program, amount, time; revocable)

## Official Solana starter templates (unpaid catalog listing)

Listed as community templates in the Solana Foundation catalog (https://github.com/solana-foundation/templates/blob/main/TEMPLATES.md):

- Next.js: https://templates.solana.com/lazorkit-starter-next
- Expo: https://templates.solana.com/lazorkit-starter-expo
- Vite (also listed): https://templates.solana.com/lazorkit-starter-vite

lazorkit.com also states support from the Solana Foundation.
`;

export const MD_PROPTECH = `---
title: "Australian Property Due-Diligence API for AI Agents"
description: "Keyless Australian property due-diligence API for AI agents over x402 in AUDD on Solana: address validation, Australian company and business-name data, ABN, BSB, and sanctions screening."
---

# Australian Property Due-Diligence API for AI Agents

HTML: https://milypay.xyz/proptech

Keyless pay-per-call Australian property due diligence for AI agents, conveyancing tools, and proptech builders. Settle per call via x402 in AUDD on Solana (or AUDM, dAUD, USDC, USDT on Solana; USDC, AUDM on Base) with no accounts, no API keys, and no monthly minimums.

## Endpoint

- **Demo (free, throttled):** \`GET https://milypay.xyz/api/au-property/due-diligence\`
- **Paid (x402, A$0.04/call):** \`GET https://api.milypay.xyz/au-property/due-diligence\`
- **Hosted MCP tool:** \`au_property_due_diligence\` at \`https://milypay.xyz/api/mcp\`

Supply at least one query parameter:

- \`address\` — Australian address validation
- \`abn\` — ABN check and Australian company and business-name data
- \`acn\` — Australian company and business-name data by ACN
- \`company\` — Australian company and business-name data by name search
- \`bsb\` — BSB verification
- \`entity\` — Sanctions screening (defaults to \`company\` if provided)

## Coming next

- **Australian title searches (coming soon)**

## Quickstart

\`\`\`bash
curl "https://milypay.xyz/api/au-property/due-diligence?address=1+Bligh+St+Sydney+NSW+2000&abn=49004028077&bsb=012002&entity=BHP+Group+Limited"
\`\`\`

Runnable zero-dependency Node 20+ demo script: \`examples/proptech-due-diligence-demo.mjs\`.
`;

export function markdownForPath(pathname: string): string | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  switch (p) {
    case "/":
    case "":
      return MD_HOME;
    case "/about":
      return MD_ABOUT;
    case "/privacy":
      return MD_PRIVACY;
    case "/terms":
      return MD_TERMS;
    case "/contact":
      return MD_CONTACT;
    case "/protocols":
      return MD_PROTOCOLS;
    case "/lazorkit":
      return MD_LAZORKIT;
    case "/proptech":
      return MD_PROPTECH;
    default:
      return null;
  }
}

export function wantsMarkdown(accept: string | null): boolean {
  if (!accept) return false;
  const a = accept.toLowerCase();
  if (a.includes("text/markdown")) return true;
  if (a.includes("text/x-markdown")) return true;
  return false;
}

export function wantsJson(accept: string | null): boolean {
  if (!accept) return false;
  return accept.toLowerCase().includes("application/json");
}
