---
title: "Milypay for Agents"
description: "Full reference for AI agents using Milypay: x402 payment flow, CLI, MCP, SDK, HTTP endpoints, AUD prices, settlement assets, and service details."
---

# Milypay for Agents

The complete way for AI agents to pay for Australian data. Milypay exposes Australian APIs over the x402 protocol, settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM), and discoverable through a CLI, an MCP server, SDKs, and raw HTTP 402. No accounts, no API keys.

Agents and crawlers are welcome here. This document describes how to use Milypay programmatically. A Milysec company.

## Quickstart

Request any endpoint. If it returns `HTTP 402 Payment Required`, pay the quoted price from an x402-aware wallet — in any asset listed on the 402, on Solana or Base — and the data returns in the same round-trip.

```
curl https://api.milypay.xyz/au-business/abn/55695484756
```

## Ways to integrate

### CLI

Call any endpoint from your terminal with the Milypay CLI.

- Free demo host by default (rate-limited)
- Paid API: `export MILYPAY_PRIVATE_KEY=…` then `npx milypay --api …`
- `npx milypay abn 55695484756`
- `npx milypay services`

### MCP (Model Context Protocol)

First-party Milypay MCP server. Agents get typed tools for every Australian data endpoint.

Hosted Streamable HTTP endpoint (read-only, free demo host): `https://milypay.xyz/api/mcp`. Or run the stdio server locally with npx:

```bash
npx -y milypay mcp
```

Claude / Cursor config:

```json
{
  "mcpServers": {
    "milypay": {
      "command": "npx",
      "args": ["-y", "milypay", "mcp"],
      "env": { "MILYPAY_HOST": "demo" }
    }
  }
}
```

- Free demo host by default (`MILYPAY_HOST=demo`)
- Paid API: set `MILYPAY_PRIVATE_KEY` and `MILYPAY_HOST=api`
- Tools (34): lookup_abn, lookup_company, address_*, weather, bsb, postage, abs_*, transit_*, energy_nem*, plates_check, au_ppsr_sample, au_ppsr_organisation_search, au_ppsr_serial_search, au_ppsr_registration_lookup, company_report, …

### SDK

A drop-in x402 client for TypeScript and Python. Wrap fetch and get auto-paid responses.

- No manual payment plumbing
- Typed Australian data responses
- Handles the 402 retry and AUD settlement

### API (raw HTTP 402)

No SDK required. Any x402-aware client speaks directly to the endpoint.

- Standard HTTP, standard 402
- Asset AUDD, network Solana
- Same round-trip settlement

### Protocols

Full reference with code and spec links: https://milypay.xyz/protocols

| Protocol | Status | Notes |
| --- | --- | --- |
| x402 v2 | Live, default | `PAYMENT-REQUIRED` → retry with `PAYMENT-SIGNATURE` (v1 `X-PAYMENT` accepted). Scheme `exact`, Solana mainnet, x402 facilitator, network fees sponsored (`extra.feePayer`). |
| Settlement assets | Live | Each 402 lists AUDD, AUDM, dAUD, USDC and USDT on Solana at the same price; the wallet picks. |
| x402 on Base | Live | Each 402 also lists USDC (EIP-3009, `extra: {name: "USD Coin", version: "2"}`) and AUDM (18 decimals, Permit2, `extra: {name: "Macropod", version: "1", assetTransferMethod: "permit2"}`) on Base mainnet `eip155:8453` (v1 `base`), payTo `0xCf7a926337018317F782916e82CAC1139d0dc3B5`, same x402 facilitator, gas sponsored. Receipts link to basescan.org. |
| MPP (Tempo) | Live, opt-in | `?rail=mpp`, `X-Payment-Rail: mpp` or `Authorization: Payment` → `WWW-Authenticate: Payment` (method tempo, pathUSD on eip155:4217). |
| Private payments (Solana) | Beta | Scheme `private-exact` in every 402 `accepts[]` (USDC, AUDD). Private transfer to the advertised shielded address, then `PAYMENT-SIGNATURE` with `{txSignature, payer, signature}` (payer signs `milypay-ring:v1:<txSignature>`). Confidential, not anonymous. https://milypay.xyz/docs/ring |
| MCP | Live | Hosted: `https://milypay.xyz/api/mcp` (Streamable HTTP, demo host). Stdio: `npx -y milypay mcp` |
| CLI / SDK | Live | `npx milypay` · `milypay-sdk` |
| HTTP + OpenAPI 3.1 | Live | https://milypay.xyz/openapi.json |
| Discovery | Live | `/.well-known/agent-card.json` (A2A), `/.well-known/mcp/server-card.json` (MCP + x402 v2 terms), `/.well-known/x402`, `/.well-known/api-catalog`, agents.md, llms.txt |
| x402 Bazaar extension | Live | `extensions.bazaar` + resource metadata on every 402 |

## Services

All services live under the `milysec/*` namespace. Prices in this table are AUD inclusive of GST.

| Endpoint | What it returns | Price |
| --- | --- | --- |
| `GET /au-business/abn/{abn}` | Entity name, status, type, ACN, GST, business names, location | $0.002 / call |
| `GET /au-business/acn/{acn}` | Same, resolved from an ACN | $0.002 / call |
| `GET /au-business/search?name=` | Matching ABNs by business or entity name | $0.004 / call |
| `GET /au-company/acn/{acn}` | Company by ACN: status, deregistration date, type, class, former names, business names held, change history | $0.002 / call |
| `GET /au-company/abn/{abn}` | Company by ABN (same record) | $0.002 / call |
| `GET /au-company/search?name=&status=` | Companies matching a name (current + former names); status=all, registered or deregistered | $0.004 / call |
| `GET /au-company/deregistered?q=` | Deregistered companies by name, with deregistration dates | $0.004 / call |
| `GET /au-company/business-names/search?q=&status=` | Business names: status, registration and cancellation dates, previous state, holder ABN | $0.004 / call |
| `GET /au-business-names/{abn}` | Every business name held by an ABN | $0.002 / call |
| `GET /au-company` · `GET /au-company/sample` | Catalogue and sample responses | Free |
| `GET /au-company-report?acn=` | Official Australian company extract (directors, office, share capital). Paid DSP only | $12 / extract |
| `POST /au-company-extract/purchase` | **Test mode**: buy a company extract, returns extractId + buyer token. Search/details $0.005 | $0.10 current / $0.20 historical |
| `GET /au-address/validate?q=` | Canonical address, GNAF PID, geocode | $0.004 / call |
| `GET /au-address/search?q=` | Ranked address matches (autocomplete) | $0.004 / call |
| `GET /au-address/geocode?q=` | Latitude / longitude for an address | $0.004 / call |
| `GET /au-super/abn/{abn}` | Super fund name, status, type, complying status, USIs | $0.002 / call |
| `GET /au-weather?q={address}` | Current conditions + multi-day forecast for an Australian address | $0.001 / call |
| `GET /au-weather?lat={lat}&lng={lng}` | Same, by coordinate | $0.001 / call |
| `GET /au-postage?from={pc}&to={pc}&weight={kg}` | Parcel rates and service options between postcodes | $0.002 / call |
| `GET /au-postage?country={cc}&weight={kg}` | International parcel rates | $0.002 / call |
| `GET /au-bsb/{bsb}` | BSB lookup: bank name, branch, address, state, postcode, services (P/E/H), merged/redirect flag | $0.002 / call |
| `GET /au-bsb/search?q=` | Search BSBs by bank name, branch, or suburb | $0.004 / call |
| `GET /au-abs/cpi` | Headline All groups CPI + QoQ/YoY | $0.003 / call |
| `GET /au-abs/dataflows?q=` | Search 1,200+ ABS dataflows | $0.002 / call |
| `GET /au-abs/data/{flow}` | ABS series (normalised observations) | $0.005 / call |
| `GET /au-transit/regions` | Live + planned AU transit regions | $0.001 / call |
| `GET /au-transit/{region}/vehicles` | GTFS-RT vehicles (`seq`/`sa`/`vic`/`nsw`, optional `?mode=`) | $0.003 / call |
| `GET /au-transit/{region}/trip-updates` | Delays / stop ETAs | $0.003 / call |
| `GET /au-transit/{region}/alerts` | Service alerts | $0.002 / call |
| `GET /au-transit/{region}/summary` | Counts + sample | $0.002 / call |
| `GET /au-energy/nem` | AEMO NEM wholesale price + demand (all regions) | $0.002 / call |
| `GET /au-energy/nem/{region}` | One NEM region (NSW1/VIC1 or NSW/VIC) | $0.002 / call |
| `GET /au-energy/notices` | AEMO market notices | $0.002 / call |
| `GET /au-phone?number=` | Phone line intel (valid/type/carrier, not identity) | $0.05 / call |
| `GET /au-plates/check?combination=&state=` | Personalised number plate availability (VIC, WA live) | $0.01 / call |
| `GET /au-plates/check?combination=&state=ALL` | Same, every state in one call | $0.05 / call |

BSB numbers can be supplied with or without the hyphen: `012-002` or `012002` both work.

Transit regions: `seq` (QLD), `sa` (Adelaide), `vic` (metro|tram|bus|vline), `nsw` (buses|sydneytrains|metro|nswtrains|ferries|lightrail).

Base URL: `https://api.milypay.xyz`.

## How payment works

1. Your agent requests a Milypay endpoint, for example `GET https://api.milypay.xyz/au-business/abn/{abn}`.
2. Milypay answers with an x402 challenge: price, accepted assets, networks (Solana and Base `eip155:8453`), and pay-to addresses.
3. Your wallet approves the micropayment. Settlement is on the asset and chain you pick, and the data returns in the same request.

## Settlement currency

Milypay is AUD-stablecoin-agnostic. On Solana it accepts **AUDD**, **AUDM**, and **dAUD** for AUD-native settlement, plus **USDC** and **USDT**. On Base mainnet (`eip155:8453`) it accepts **USDC** (EIP-3009) and **AUDM** (Permit2, 18 decimals). See https://milypay.xyz/stables for the full reference.

## List your API

Wrap any existing Australian API with the Milypay reference implementation, set a price in AUD, and it becomes discoverable and payable by x402 agents. Start at https://milypay.xyz/contact.

## FAQ

**What can an agent do with Milypay?**
Discover Australian data services, get a price in AUD, pay per call, and receive data, all autonomously over x402.

**Do I need an account or API key?**
No. Payment is the authentication. Any x402-aware client can transact.

**How do agents pay?**
With an x402-aware wallet. The first response is an HTTP 402 with the price; the wallet approves it and the request is retried with payment.

**What does it cost?**
Per call, priced in AUD. See the services table. No subscriptions or minimums.

**Which currency is settlement in?**
AUD stablecoins on Solana: AUDD, AUDM, and dAUD. USDC and USDT are also accepted for catalog compatibility.

**Which network?**
Solana by default, or Base mainnet (`eip155:8453`) with USDC or AUDM. Both are listed on every 402 challenge.

## Links

- Home: https://milypay.xyz
- AUD stablecoins: https://milypay.xyz/stables
- Protocols: https://milypay.xyz/protocols
- LazorKit (auth/permission layer positioning): https://milypay.xyz/lazorkit
- Solana.ai (Solana Foundation AI hub; Milypay is not listed there): https://solana.ai
- Contact and list an API: https://milypay.xyz/contact
- Namespace: `milysec/*`
- x402 specification: https://x402.org
- Parent company: https://milysec.com


### Australian company extract (`/au-company-report`)

Official company extract PDF via DSP (directors, officeholders, share capital).

| Host | Behaviour | Price |
|------|-----------|-------|
| `milypay.xyz` | Sandbox demo PDF | free / throttled |
| `api.milypay.xyz` | **Live** extract | **12 AUD incl. GST** (always paid) |

```bash
# sandbox demo
curl "https://milypay.xyz/api/au-company-report?acn=695484756&type=current"

# live paid
npx milypay --api company-report 695484756
```

Response includes `pdfBase64`, `pdfBytes`, `requestId`, `status`.
MCP tool: `company_report`.

### Company extracts (`/au-company-extract`) — TEST MODE

Test environment. Search and details reflect the company register; extract contents are dummy test data
(`SAMPLE ORGANISATION NAME`). Every response includes `"environment": "UAT"` and `"testMode": true`.
Test prices are AUD inclusive of GST.

| Endpoint | Price (test) | Notes |
| --- | --- | --- |
| `GET /au-company-extract/search?name=` | $0.005 | Name search only. Use `NNINumber` (ACN for companies) |
| `GET /au-company-extract/company/{nni}` | $0.005 | Details + `canPurchaseCurrent` / `canPurchaseHistorical` |
| `GET /au-company-extract/business/{nni}` | $0.005 | Business name details |
| `POST /au-company-extract/purchase` | $0.10 current / $0.20 historical | Body `{"nni","kind":"company","type":"current"}`. Always paid. Returns `extractId` + `token` |
| `GET /au-company-extract/status/{id}?token=` | free (token) | Poll every 5-10s until `Complete` |
| `GET /au-company-extract/extract/{id}?token=&pdf=1` | free (token) | JSON + optional `pdfBase64`; `&format=pdf` streams the PDF |

```bash
curl "https://milypay.xyz/api/au-company-extract/search?name=milysec"
curl "https://milypay.xyz/api/au-company-extract/company/695484756"
# paid purchase (x402) — sign the 402 challenge and retry with PAYMENT-SIGNATURE
curl -i -X POST https://api.milypay.xyz/au-company-extract/purchase \
  -H 'content-type: application/json' -d '{"nni":"695484756","kind":"company","type":"current"}'
```

CLI: `npx milypay company-extract search milysec` · `npx milypay company-extract company 695484756` · `npx milypay company-extract purchase 695484756 --type current` · `npx milypay company-extract status <id> --token <t>` · `npx milypay company-extract extract <id> --token <t> --out extract.pdf`
MCP: `company_extract_catalogue`, `company_extract_search`, `company_extract_company`, `company_extract_business`, `company_extract_purchase`, `company_extract_status`, `company_extract_download`

The buyer token is the only way to read status/download. Payment is settled only if the upstream purchase succeeds.
Production pricing will exceed the supplier's A$12 (current) / A$23 (current + historical) cost.

## ABS statistics

Australian Bureau of Statistics via SDMX Data API (no upstream key).

ABS data temporarily unavailable: the ABS has taken its website and Data API offline and expects them back from 9am 4 January 2027 AEDT. Until then these endpoints return the last successful response marked "stale": true when one is cached, otherwise HTTP 503 with a Retry-After header.

```
GET /au-abs/dataflows?q=CPI
GET /au-abs/dataflow/CPI
GET /au-abs/data/CPI?key=1.10001.10.50.Q&startPeriod=2020
# key=all returns at most maxSeries series (default 50, max 200); check `truncated`
GET /au-abs/cpi
```

CLI: `npx milypay cpi` · `npx milypay abs dataflows wage`
MCP: `abs_cpi`, `abs_dataflows`, `abs_data`
Prices: dataflows/meta $0.002 · data $0.005 · cpi $0.003
Attribution: ABS CC BY 4.0

## Public transport (GTFS-Realtime)

Live GTFS-RT (QLD/SA open; VIC/NSW via configured portal keys):

| Region | Id | Operator | Modes |
|--------|----|----------|-------|
| South East Queensland | `seq` | Translink | — |
| Adelaide | `sa` | Adelaide Metro | — |
| Victoria | `vic` | Transport Victoria | metro tram bus vline |
| New South Wales | `nsw` | TfNSW | buses sydneytrains metro nswtrains ferries lightrail |

```
GET /au-transit/regions
GET /au-transit/seq/vehicles?limit=20
GET /au-transit/vic/summary?mode=tram
GET /au-transit/nsw/vehicles?mode=sydneytrains&limit=10
GET /au-transit/sa/alerts
```

CLI: `npx milypay transit seq vehicles --limit 10` · `npx milypay transit nsw summary --mode buses`
MCP: `transit_vehicles`, `transit_trip_updates`, `transit_alerts`, `transit_summary`, `transit_regions`
Prices: regions $0.001 · summary/alerts $0.002 · vehicles/trips $0.003

## Energy (AEMO NEM)

Live wholesale electricity — no upstream key:

```
GET /au-energy
GET /au-energy/nem
GET /au-energy/nem/NSW1
GET /au-energy/nem/VIC
GET /au-energy/notices?limit=10
```

CLI: `npx milypay nem` · `npx milypay nem vic` · `npx milypay energy notices`
MCP: `energy_nem` · `energy_nem_region` · `energy_notices`
Prices: catalogue $0.001 · nem/notices $0.002

Wholesale spot $/MWh (not retail). Regions: NSW1 QLD1 SA1 TAS1 VIC1.
Source: AEMO ELEC_NEM_SUMMARY.

## Phone line lookup

Line intelligence only (not personal identity / CNAM):

```
GET /au-phone?number=%2B61412345678
GET /au-phone/%2B61412345678
```

AU mobiles accepted as `04xxxxxxxx` (normalized to +61).

Returns: valid, country, national format, line type, carrier name, MCC/MNC.

CLI: `npx milypay phone +61412345678`
MCP: `lookup_phone`
Price: **$0.05** / call

Does **not** return caller name or person identity for anonymous x402 wallets.

## Australian company and business-name data (`/au-company`)

Weekly register snapshots: companies (including those deregistered in roughly the last 12 months, with former names) and business names (with registration and cancellation dates).

```
GET /au-company                                         # free catalogue: routes, prices, data dates
GET /au-company/sample                                  # free sample responses
GET /au-company/acn/004028077                           # $0.002
GET /au-company/abn/49004028077                         # $0.002
GET /au-company/search?name=bhp%20group&status=all      # $0.004
GET /au-company/deregistered?q=copperco                 # $0.004
GET /au-company/business-names/search?q=smith%20plumbing&status=registered   # $0.004
GET /au-business-names/49004028077                      # $0.002
```

Not charged: invalid ACN or ABN checksum, empty query or bad status (400, before any 402), not found (404), store errors (503).
History: register dates (registration, renames, deregistration) plus week-on-week snapshot diffs from 30 Nov 2026.
Every response carries `attribution`, `licence` and `asAt`. Reuse is allowed, including commercially, if you keep the credit: see https://milypay.xyz/terms#data-licences.
CLI: `npx milypay company 004028077`, `milypay deregistered <name>`, `milypay business-names <abn|name>` · MCP: `lookup_company`, `lookup_company_abn`, `search_company`, `search_deregistered_companies`, `search_business_names`, `business_names_by_abn`.

## Number plates (`/au-plates`)

Personalised / custom plate availability from each state's official checker.

```
GET /au-plates/check?combination=ONESOL&state=VIC            # $0.01
GET /au-plates/check?combination=ONESOL&state=WA             # $0.01
GET /au-plates/check?combination=ONESOL&state=ALL            # $0.05, every state
GET /au-plates                                               # $0.001, states + rules
```

Optional `vehicleType=car|motorcycle|trailer` (default `car`).

| State | Checker | Milypay |
|-------|---------|---------|
| VIC | VPlates | Live |
| WA | Department of Transport WA quick check | Live |
| NSW | myPlates | Not automated (bot wall) |
| QLD | PPQ | Not automated |
| SA | EzyPlates | Not automated (bot challenge) |
| TAS | TasPlates | Not automated (reCAPTCHA) |
| ACT | Access Canberra | No online checker |
| NT | MVR Plates Online | Not automated (reCAPTCHA) |

Response: `{combination, state, vehicleType, available, status, source, checkedAt, cached}`.
No charge for: invalid combinations (400), unsupported states (501), or upstream failures (502/503).
CLI: `npx milypay plates ONESOL --state VIC` · MCP: `plates_check`.
Results are indicative; the state still has to approve the plate.

## Networks

- **Solana (default):** x402 — USDC / USDT / AUDD / AUDM / dAUD
- **Base mainnet (`eip155:8453`):** x402 — USDC (EIP-3009) / AUDM (Permit2, 18 decimals). Pay with any x402 EVM client (e.g. `@x402/evm`).
- **Private payments (beta):** confidential, not anonymous: amount and asset are hidden on-chain, sender and recipient are public. `milypay ring shield 0.10 --asset USDC`, then any command with `--rail ring`. Sponsored, rate-limited endpoints at `https://api.milypay.xyz/ring/{rpc,indexer,prover}`. 409 with `retryable: true` means resend the same header in ~2s; a verified payment can be retried for the same URL for 600s. Guide: https://milypay.xyz/docs/ring
- **Tempo MPP (live):** pay with pathUSD on Tempo via Machine Payments Protocol. Use `?rail=mpp` or header `X-Payment-Rail: mpp` / `Authorization: Payment …`. See `docs/TEMPO.md`.
- **Tempo x402 (scaffold):** `TEMPO_X402=true` only when a facilitator settles `eip155:4217`.

## Rides (quote only)

Ride-hail price / ETA / products — **no booking**.

| Path | Price | Notes |
|------|-------|-------|
| `/au-rides` | $0.001 | Catalogue |
| `/au-rides/quote?start_lat&start_lng&end_lat&end_lng` | $0.01 | Price estimates |
| `/au-rides/eta?start_lat&start_lng` | $0.01 | Pickup ETAs |
| `/au-rides/products?lat&lng` | $0.005 | Products at point |

## Verification checks (`/au-check`)

Australian verification checks (x402). TFN and Director ID are **checksums only**.

| Endpoint | Price | Notes |
| --- | --- | --- |
| `GET /au-check` | $0.001 | Catalogue |
| `GET /au-check/postcode?postcode=` | $0.01 | Suburbs in postcode (AU/NZ `country=`) |
| `GET /au-check/reverse?lat=&lng=` | $0.01 | Reverse geocode |
| `GET /au-check/suburb?q=` | $0.005 | Suburb autocomplete |
| `GET /au-check/activity?q=` | $0.005 | ANZSIC / business activity |
| `GET /au-check/company-name?name=` | $0.01 | Company name availability |
| `GET /au-check/business-name?name=` | $0.01 | Business name availability |
| `GET /au-check/sanctions?name=` | $0.03 | 11 sanctions lists |
| `GET /au-property/due-diligence?address=&abn=&acn=&company=&bsb=&entity=` | $0.04 | Composite Australian property due-diligence report (address, ABN, Australian company and business-name data, BSB, sanctions). Australian title searches: coming soon. |
| `GET /au-check/director-id?id=` | $0.01 | Director ID checksum (not live ABRS) |
| `GET /au-check/tfn?tfn=` | $0.01 | TFN checksum (not a live register lookup) |
| `GET /au-check/email?email=` | $0.01 | Email MX/deliverability |

CLI: `npx milypay check postcode 2000`
MCP: `check_catalogue`, `check_postcode`, `check_reverse`, `check_suburb`, `check_activity`, `check_company_name`, `check_business_name`, `check_sanctions`, `check_director_id`, `check_tfn`, `check_email`

### Australian security-interest & vehicle encumbrance searches (`/au-ppsr/*`)

- `GET /au-ppsr` — Free catalogue
- `GET /au-ppsr/sample` — Free fictional example responses (`sample: true`)
- `GET|POST /au-ppsr/organisation?acn={acn}` (also `abn`, `arbn`, `arsn`) — $7.50 AUD
- `GET|POST /au-ppsr/serial?vin={vin}` (or `serial` + `type=chassis|hin|aircraft`) — $7.50 AUD
- `GET|POST /au-ppsr/registration?number={15-digit-number}` — $7.50 AUD
- `GET /au-ppsr/searches/{id}?token={token}` and `/au-ppsr/searches/{id}/certificates/{cert}?token={token}` — Free status polling and PDF certificate download with buyer token
- CLI: `npx milypay ppsr sample`, `npx milypay ppsr organisation 004028077`, `npx milypay ppsr serial <vin>`
