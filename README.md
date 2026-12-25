# Milypay

Agent-native payments and Australian data on the [x402](https://x402.org) protocol, settled in AUD stablecoins. A [Milysec](https://milysec.com) company.

Milypay is the x402 service provider built for Australia. AI agents get pay-per-call access to Australian government and commercial data, settled on Solana in AUDD (default), AUDM, dAUD, USDC or USDT (or on Base in USDC or AUDM). Prices are AUD inclusive of GST. No API keys, no signup.

- Site: https://milypay.xyz
- API: https://api.milypay.xyz
- Live demo: https://milypay.xyz/demo
- For agents: https://milypay.xyz/agents.md
- CLI: `npx milypay` (see [`cli/`](./cli))
- SDK: [`milypay-sdk`](https://www.npmjs.com/package/milypay-sdk) (see [`packages/sdk/`](./packages/sdk))
- Discovery: [`/.well-known/x402`](https://milypay.xyz/.well-known/x402) · [`/openapi.json`](https://milypay.xyz/openapi.json) · [`/llms.txt`](https://milypay.xyz/llms.txt)
- X: [@1milysec](https://x.com/1milysec) · LinkedIn: [Milysec](https://www.linkedin.com/company/milysec/)

## SDK

```bash
npm i milypay-sdk
```

```ts
import { Milypay } from "milypay-sdk";
const au = new Milypay({ host: "demo" });
await au.business.abn("55695484756");
```

## CLI

```bash
# free demo (rate-limited)
npx milypay abn 55695484756
npx milypay company 695484756
npx milypay deregistered Milysec
npx milypay business-names 55695484756
npx milypay services

# paid API
export MILYPAY_PRIVATE_KEY=<base58-secret>
npx milypay --api abn 55695484756

# MCP (Claude / Cursor)
npx milypay mcp
```

Package lives in [`cli/`](./cli).

## Services

| Endpoint | What it is | Status |
| --- | --- | --- |
| `au-business` | ABN / ACN lookup and name search | Live · Solana and Base |
| `au-company` | Australian company and business-name data: ACN/ABN lookup ($0.002), name / deregistered / business-name search ($0.004). Free catalogue `/au-company` and `/au-company/sample`. CLI: `company`, `deregistered`, `business-names`. MCP tools included. | Live · Solana and Base |
| `au-company-report` | Official Australian company extract | Live · Solana and Base |
| `au-address` | G-NAF address validate, search, geocode | Live · Solana and Base |
| `au-super` | Super fund lookup by ABN | Live · Solana and Base |
| `au-weather` | Current conditions and forecast by address or coordinate | Live · Solana and Base |
| `au-postage` | Parcel rates between postcodes | Live · Solana and Base |
| `au-bsb` | BSB lookup and search | Live · Solana and Base |
| `au-abs` | ABS statistics: dataflows, series, CPI | Live · Solana and Base |
| `au-energy` | NEM wholesale price and demand, market notices | Live · Solana and Base |
| `au-transit` | GTFS-Realtime: SEQ, Adelaide, Victoria, NSW | Live · Solana and Base |
| `au-rides` | Ride-hail price and ETA estimates (quote only) | Live · Solana and Base |
| `au-phone` | Phone line intelligence (not identity) | Live · Solana and Base |
| `au-check` | Verification checks: postcode, reverse geo, names, sanctions, checksums | Live · Solana and Base |
| `au-plates` | Personalised plate availability (VIC, WA) | Live · Solana and Base |
| `domains` | Domain availability, quote, register | Live · Solana and Base |
| `au-tracking` | Parcel tracking | Coming soon |
| Market data | More Australian data, including market data | Coming soon |

### Examples

```bash
# Business identity by ABN
curl https://api.milypay.xyz/au-business/abn/55695484756

# Business by ACN, or name search
curl https://api.milypay.xyz/au-business/acn/695484756
curl "https://api.milypay.xyz/au-business/search?name=milysec"

# Address validation / search / geocoding
curl "https://api.milypay.xyz/au-address/validate?q=1 bligh st sydney"
curl "https://api.milypay.xyz/au-address/search?q=120 collins st melbourne"
curl "https://api.milypay.xyz/au-address/geocode?q=200 adelaide st brisbane"

# Australian company and business-name data
curl https://api.milypay.xyz/au-company/acn/695484756
curl "https://api.milypay.xyz/au-company/search?name=milysec"
curl "https://api.milypay.xyz/au-company/deregistered?q=milysec"
curl "https://api.milypay.xyz/au-company/business-names/search?q=milysec"
curl https://api.milypay.xyz/au-business-names/55695484756
# free catalogue and samples
curl https://api.milypay.xyz/au-company
curl https://api.milypay.xyz/au-company/sample

# Super fund by ABN (fund name, status, type, USIs)
curl https://api.milypay.xyz/au-super/abn/65714394898
```

**Payments are live on the API host.** A request to `https://api.milypay.xyz/...` without payment returns `HTTP 402` with a `PAYMENT-REQUIRED` challenge (AUDD by default; AUDM, dAUD, USDC and USDT also accepted on Solana, and USDC and AUDM on Base mainnet `eip155:8453`); the agent pays and retries. The same endpoints on the website host (`https://milypay.xyz/api/...`) and the live demo remain free and per-IP rate limited.

## Stack

- Next.js 16 (App Router) on Workers via [OpenNext](https://opennext.js.org)
- Turso (libSQL) for the G-NAF address index, queried over the HTTP pipeline API
- x402 settlement on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base mainnet (USDC, AUDM)
- Resend for transactional email
- Tailwind CSS v4

## Project layout

```
src/app/                  pages (home, /demo, /stables, /contact) + metadata
src/app/api/au-business/  ABN / ACN / name-search routes (ABR)
src/app/api/au-address/   validate / search / geocode routes (G-NAF)
src/lib/abr.ts            ABR ABN Lookup client
src/lib/gnaf.ts           Turso/libSQL address client (FTS5)
src/lib/x402.ts           x402 payment gate (+ per-IP throttle)
public/agents.md          agent-facing API guide
public/llms.txt           llmstxt.org discovery file
keepwarm/                 cron Worker that keeps the address database hydrated
```

## Local development

```bash
pnpm install
pnpm dev                  # Next dev server
pnpm cf:build             # OpenNext build for Workers
pnpm cf:deploy            # build + deploy the Worker
```

## Configuration

Non-secret config lives in `wrangler.jsonc` (`vars`). Secrets are set with `wrangler secret put` and are never committed:

| Secret | Purpose |
| --- | --- |
| `ABR_GUID` | ABN Lookup web-services authentication GUID |
| `SFL_GUID` | Super Fund Lookup GUID (pending) |
| `TURSO_AUTH_TOKEN` | Address database token |
| `RESEND_API_KEY` | Contact-form email |

x402 settlement (when enabled): `X402_ENABLED=true`, `PAY_TO_WALLET`, `AUDD_MINT`.

### Arc testnet USDC (off unless you opt in)

Arc testnet can be added to the 402 challenge without changing Solana or Base. Leave it unset in production. Full steps, including the Circle faucet: [`docs/ARC.md`](docs/ARC.md).

```bash
X402_ENABLED=true ARC_X402=true \
ARC_PAY_TO=0xYourReceiveAddress \
ARC_SELLER_PRIVATE_KEY=0xYourReceiveAddressKey \
pnpm dev

# other terminal, after funding the buyer at https://faucet.circle.com (Arc Testnet, USDC)
MILYPAY_ARC_BUYER_PRIVATE_KEY=0xBuyerKey node scripts/arc-x402-demo.mjs
```

The script prints the ABN lookup's 402 (Arc USDC is listed with the other accepts) and then pays `GET /api/au-plates`, which returns data without the ABR credential. Keys stay in the environment. Do not commit them. Circle Facilitator Service settles the USDC transfer.

## Data sources and attribution

- Business data: Australian Business Register (ABR), Australian Taxation Office.
- Address data: Incorporates or developed using G-NAF (c) Geoscape Australia, licensed under the open G-NAF licence. Per-call lookups only; no bulk redistribution.

## License

Proprietary. (c) Milysec Pty Ltd.


## Status

- Live: https://milypay.xyz/status
- JSON: https://milypay.xyz/api/status?deep=1

## ABS statistics

Australian Bureau of Statistics via SDMX Data API (no upstream key).

```
GET /au-abs/dataflows?q=CPI
GET /au-abs/dataflow/CPI
GET /au-abs/data/CPI?key=1.10001.10.50.Q&startPeriod=2020
GET /au-abs/cpi
```

CLI: `npx milypay cpi` · `npx milypay abs dataflows wage`
MCP: `abs_cpi`, `abs_dataflows`, `abs_data`
Prices: dataflows/meta $0.002 · data $0.005 · cpi $0.003
Attribution: ABS CC BY 4.0

## Public transport (GTFS-Realtime)

Live GTFS-Realtime feeds:

| Region | Id | Operator |
|--------|----|----------|
| South East Queensland | `seq` | Translink |
| Adelaide | `sa` | Adelaide Metro |
| Victoria | `vic` | Transport Victoria / PTV (`mode=metro|tram|bus|vline`) |
| New South Wales | `nsw` | Transport for NSW (`mode=buses|sydneytrains|metro|nswtrains|ferries|lightrail`) |

Any other region id returns 404.

```
GET /au-transit/regions
GET /au-transit/seq/vehicles?limit=20
GET /au-transit/seq/trip-updates?routeId=
GET /au-transit/sa/alerts
GET /au-transit/seq/summary
```

CLI: `npx milypay transit seq vehicles --limit 10`
MCP: `transit_vehicles`, `transit_trip_updates`, `transit_alerts`, `transit_summary`, `transit_regions`
Prices: regions $0.001 · summary/alerts $0.002 · vehicles/trips $0.003

VIC uses a `KeyId` header and NSW an `apikey` header upstream, both set as Worker secrets. QLD SEQ and SA feeds need no key.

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

## Ride-hail quotes (quote only)

No booking. Coordinates are decimal degrees (WGS84).

```
GET /au-rides                                                  catalogue        $0.001
GET /au-rides/quote?start_lat=&start_lng=&end_lat=&end_lng=    price estimates  $0.01
GET /au-rides/eta?start_lat=&start_lng=                        pickup ETAs      $0.01
GET /au-rides/products?lat=&lng=                               products         $0.005
```

CLI/MCP: `rides_quote`, `rides_eta`, `rides_products`

## Domains (agent checkout)

```
GET  /domains                         catalogue                 $0.001
GET  /domains/check?name=             availability + cost       $0.01
GET  /domains/quote?name=&years=      checkout price            $0.01
POST /domains/register                pay the quoted amount via x402
```

MCP: `domains_check`, `domains_quote`

## Verification checks

```
GET /au-check                       catalogue                  $0.001
GET /au-check/postcode?postcode=    suburbs in a postcode      $0.01
GET /au-check/reverse?lat=&lng=     reverse geocode            $0.01
GET /au-check/suburb?q=             suburb autocomplete        $0.005
GET /au-check/activity?q=           ANZSIC activity search     $0.005
GET /au-check/company-name?name=    Company name availability  $0.01
GET /au-check/business-name?name=   business name avail.       $0.01
GET /au-check/sanctions?name=       sanctions (11 lists)       $0.03
GET /au-check/director-id?id=       Director ID checksum       $0.01
GET /au-check/tfn?tfn=              TFN checksum               $0.01
GET /au-check/email?email=          email validation           $0.01
```

MCP: `check_postcode`, `check_company_name`, `check_sanctions`, `check_email`

Prices are per call; the live source of truth is https://milypay.xyz/.well-known/x402 .
