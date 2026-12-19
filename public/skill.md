---
title: Milypay agent instructions
description: How coding agents discover, set up, call, pay for, and verify Milypay, the pay-per-call Australian data API over x402 (CLI, MCP, SDK, and raw HTTP).
---

# Milypay agent instructions

Milypay gives AI agents pay-per-call access to Australian data: ABN lookups, Australian company and business-name data, addresses, super funds, BSBs, postage, weather, ABS statistics, public transport, NEM energy, phone line checks, personalised plate availability, and verification checks. There are no accounts and no API keys. Payment is the authentication.

This file is also served at https://milypay.xyz/skill.md. The longer reference is https://milypay.xyz/agents.md.

## Hosts

| Host | Base URL | Payment | Use for |
| --- | --- | --- | --- |
| Demo (free, rate-limited) | `https://milypay.xyz/api` | None | Development, tests, evaluation |
| Paid (live) | `https://api.milypay.xyz` | x402 per call | Production calls |

The same path works on both hosts. Demo: `GET https://milypay.xyz/api/au-business/abn/55695484756`. Paid: `GET https://api.milypay.xyz/au-business/abn/55695484756`.

## Setup order

1. **Discover.** Read https://milypay.xyz/llms.txt, https://milypay.xyz/openapi.json (OpenAPI 3.1), and https://milypay.xyz/.well-known/x402 (prices and accepted assets).
2. **Try the demo host.** Call the endpoint you need on `https://milypay.xyz/api` and check the response shape.
3. **Pick an integration.** MCP, CLI, SDK, or raw HTTP (see below).
4. **Go paid only when needed.** Point at `https://api.milypay.xyz` and configure an x402 wallet. Never spend funds without the owner's approval.
5. **Verify.** Run the checks at the end of this file.

## Ways to integrate

### MCP

- **Hosted (Streamable HTTP):** `https://milypay.xyz/api/mcp`. Read-only tools that call the free demo host. Send JSON-RPC `initialize`, `tools/list`, and `tools/call` with POST. No key needed.
- **Local (stdio):** `npx -y milypay mcp`. Supports paid calls when a wallet key is set.

```json
{
  "mcpServers": {
    "milypay": { "url": "https://milypay.xyz/api/mcp" }
  }
}
```

Stdio config: `"command": "npx", "args": ["-y", "milypay", "mcp"]`, with `MILYPAY_HOST=demo` for free calls, or `MILYPAY_HOST=api` plus `MILYPAY_PRIVATE_KEY` for paid calls.

### CLI

```bash
npx milypay services
npx milypay abn 55695484756            # demo host
MILYPAY_PRIVATE_KEY=... npx milypay --api abn 55695484756   # paid host
```

### SDK

TypeScript: `milypay-sdk`. It wraps fetch, handles the 402 retry, and returns typed responses.

### Raw HTTP 402

1. Request the paid URL.
2. On `HTTP 402 Payment Required`, read the `PAYMENT-REQUIRED` header (base64 JSON) listing price, network, asset, and payTo.
3. Sign a payment for one listed option and retry with the `PAYMENT-SIGNATURE` header (v1 clients may use `X-PAYMENT`).
4. The data and a `PAYMENT-RESPONSE` receipt come back in the same round trip.

```bash
curl -i https://api.milypay.xyz/au-business/abn/55695484756   # expect 402 with PAYMENT-REQUIRED
```

## Payment conventions

- Protocol: x402 v2, scheme `exact`.
- Solana: AUDD, AUDM, dAUD, USDC, USDT. Pay-to `mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA`.
- Base (`eip155:8453`): USDC, AUDM. Pay-to `0xCf7a926337018317F782916e82CAC1139d0dc3B5`.
- Prices are in AUD, per call, listed in the OpenAPI document and the x402 manifest.
- Always pay an option exactly as quoted in the 402. Do not guess amounts or addresses.

## Constraints

- Use the demo host for tests. Do not loop paid calls.
- The demo host is rate-limited; back off on HTTP 429.
- Keep private keys in environment variables or a secret store. Never log them or put them in URLs.
- Plate checks cover personalised-plate availability only. There is no registration or vehicle lookup.
- Director ID and TFN checks are checksum validation only, not register lookups.
- Ride endpoints return quotes only; nothing is booked.
- Property due diligence: `GET /au-property/due-diligence` (address, ABN, Australian company and business-name data, BSB, sanctions in one call; MCP tool `au_property_due_diligence`; guide at https://milypay.xyz/proptech). Australian title searches: coming soon.
- Market and exchange data: coming soon.
- Errors are JSON with `error`, `code`, and `resolution`. Unknown API paths return a JSON 404 that points to the OpenAPI document.

## Verification steps

```bash
# 1. Demo call succeeds
curl -fsS https://milypay.xyz/api/au-business/abn/55695484756 | head -c 300

# 2. Paid host asks for payment
curl -s -o /dev/null -w '%{http_code}\n' https://api.milypay.xyz/au-business/abn/55695484756   # 402

# 3. Discovery documents
curl -fsS https://milypay.xyz/openapi.json > /dev/null && echo openapi ok
curl -fsS https://milypay.xyz/.well-known/x402 > /dev/null && echo x402 ok

# 4. Hosted MCP lists tools
curl -fsS https://milypay.xyz/api/mcp -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 5. Markdown for agents
curl -fsSI -H 'Accept: text/markdown' https://milypay.xyz/ | grep -i 'content-type\|content-signal'
```

A working setup returns data in step 1, `402` in step 2, and a JSON tool list in step 4.

## Links

- Agents reference: https://milypay.xyz/agents.md
- Docs: https://milypay.xyz/docs
- Proptech due-diligence API: https://milypay.xyz/proptech
- Quickstart: https://milypay.xyz/quickstart
- MCP notes: https://milypay.xyz/mcp
- Protocols: https://milypay.xyz/protocols
- Source: https://github.com/milysecond/milypay
- Contact: https://milypay.xyz/contact
