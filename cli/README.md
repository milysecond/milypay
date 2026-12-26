# milypay CLI

Terminal client for [Milypay](https://milypay.xyz) — Australian data over [x402](https://x402.org).

`milypay@0.3.1` adds an Examples section to `milypay --help` and per-command help (`milypay help company-extract`, `milypay company-extract --help`). Base payments, plates, and private payments shipped in 0.3.0.

```bash
# free demo host (rate-limited, no wallet)
npx milypay --demo abn 55695484756

# paid API on Solana (AUDD/USDC/…)
export MILYPAY_PRIVATE_KEY=<base58-secret>
npx milypay --api abn 55695484756

# paid API on Base (AUDM)
export MILYPAY_EVM_PRIVATE_KEY=0x...
npx milypay --api --network base --asset AUDM bsb 062-000
```

## Install

```bash
npm i -g milypay
# or one-shot
npx milypay <command>
```

## Commands

| Command | What |
|---------|------|
| `milypay services` | List endpoints + AUD prices |
| `milypay abn <abn>` | ABR business by ABN |
| `milypay acn <acn>` | ABR business by ACN |
| `milypay business search <name>` | ABN name search |
| `milypay company <acn\|abn|name>` | Australian company lookup or search |
| `milypay company-report <acn>` | Official Australian company extract |
| `milypay plates <combo> [--state VIC\|WA\|ALL] [--vehicle car\|motorcycle\|trailer]` | Number plate availability |
| `milypay address validate\|search\|geocode <q>` | G-NAF |
| `milypay super <abn>` | Super fund |
| `milypay weather <address>` | Weather forecast |
| `milypay bsb <bsb>` | BSB lookup |
| `milypay bsb search <q>` | BSB search |
| `milypay postage --from 3000 --to 2000 --weight 1` | Postage rates |
| `milypay abs dataflows\|dataflow\|data …` | ABS (`abs data CPI --key 1.10001.10.50.Q --start 2024`) |
| `milypay cpi [start]` | Headline CPI |
| `milypay transit regions` · `milypay transit <seq\|sa\|vic\|nsw> [vehicles\|trips\|alerts\|summary]` | GTFS-RT feeds |
| `milypay nem [region]` · `milypay energy notices\|catalogue` | AEMO NEM |
| `milypay phone <number>` | Phone line intel |
| `milypay check <postcode\|reverse\|suburb\|activity\|company-name\|business-name\|sanctions\|director-id\|tfn\|email> <value>` | Verification checks |
| `milypay company-extract search <name>` | Company extract search (test mode) |
| `milypay company-extract company\|business <nni>` | Details + purchasable flags |
| `milypay company-extract purchase <nni> [--type current\|historical]` | Buy extract (paid, POST) |
| `milypay company-extract status\|extract <id> --token <t> [--out f.pdf]` | Status / download |
| `milypay status` · `milypay stats` | Health / usage |
| `milypay fund status\|session` | Wallet funding (sandbox) |
| `milypay domains check\|quote <name>` | DNS check/quote |
| `milypay rides quote -33.87 151.21 -33.90 151.20` | Ride-hail estimates (no booking) |
| `milypay call /path` | Raw path |
| `milypay whoami` | Configured wallet |

## Examples

Verified against the free demo host (`--demo`). Purchase and `--api` lines are paid — do not run those unless you mean to pay.

```bash
milypay --demo abn 55695484756
milypay acn 695484756
milypay company 695484756
milypay company Milysec
milypay business search Milysec

# company extract by name: search → NNI (ACN) → details → purchase
milypay company-extract search Milysec
milypay company-extract company 695484756
milypay --api company-extract purchase 695484756 --type current    # paid

milypay bsb 062-000
milypay weather "1 Collins St, Melbourne VIC 3000"
milypay plates ONESOL --state WA
milypay postage --from 3000 --to 2000 --weight 1 --length 20 --width 15 --height 10
milypay cpi
milypay transit vic alerts
milypay check postcode 3000

# force the free demo host
milypay --demo bsb 062-000

# paid API on Base (AUDM)
export MILYPAY_EVM_PRIVATE_KEY=0x...
milypay --api --network base --asset AUDM bsb 062-000

# paid API on Solana
export MILYPAY_PRIVATE_KEY=<base58 secret>
milypay --api bsb 062-000

milypay help company-extract  # also: milypay company-extract --help
```

## Transit

```bash
npx milypay transit regions
npx milypay transit seq vehicles --limit 10
npx milypay transit sa trips --route 100 --limit 5
npx milypay transit vic summary --mode tram
npx milypay transit nsw vehicles --mode sydneytrains --limit 10
```

| Flag | Meaning |
|------|---------|
| `--mode <m>` | `vic`: metro, tram, bus, vline · `nsw`: buses, sydneytrains, metro, nswtrains, ferries, lightrail (`summary` also takes `all`) |
| `--route <id>` | Filter by route id |
| `--stop <id>` | Filter trip updates by stop id |
| `--limit <n>` | Max items |

Prices on the paid API: regions $0.001 · summary/alerts $0.002 · vehicles/trips $0.003.


## MCP

Stdio only: `npx -y milypay mcp` (set `MILYPAY_HOST=demo`, or `api` + `MILYPAY_PRIVATE_KEY`).

## Flags

Subcommand flags (`--from`, `--limit`, `--token` …) and negative numbers (`-33.87`) pass through to the command.


- `--demo` — force `https://milypay.xyz` (free)
- `--api` — force `https://api.milypay.xyz` (needs wallet)
- `--base <url>` — custom base
- `--rpc <url>` — Solana RPC for payments
- `--network base` — pay on Base mainnet (`eip155:8453`) with `MILYPAY_EVM_PRIVATE_KEY`
- `--asset USDC|AUDM` — Base asset (USDC default)
- `--quiet` — hide progress on stderr
- `--json` — pretty JSON (default for data cmds)

## Number plates

```bash
npx milypay plates ONESOL --state WA         # $0.01 on the paid API
npx milypay plates ONESOL --state ALL        # every state, $0.05
npx milypay plates 1SOL --state WA --vehicle motorcycle
```

Live states: WA (Department of Transport) and VIC (VPlates). Prefer WA; VIC may fail if the
state's site shows a bot check (you are not charged). NSW, QLD, SA, TAS, ACT and NT return
`501 state_not_supported` before any payment. Invalid combinations return `400` before payment.
If the state's checker is down or blocks the lookup you get `502`/`503` and are not charged.
MCP tool: `plates_check`.

## Wallet env

Any one of:

- `MILYPAY_PRIVATE_KEY`
- `MILYPAY_SECRET`
- `SOLANA_PAYER_SECRET`
- `SOLANA_PRIVATE_KEY`

Value: base58 secret key **or** JSON byte array.

Optional: `SOLANA_RPC_URL` / `HELIUS_RPC_URL`.

## Defaults

| Wallet | Host |
|--------|------|
| set | `https://api.milypay.xyz` (x402 pay-per-call) |
| unset | `https://milypay.xyz` (free demo, throttled) |

## Docs

- Agents: https://milypay.xyz/agents.md
- Full ref: https://milypay.xyz/llms-full.txt
- Manifest: https://milypay.xyz/.well-known/x402

A [Milysec](https://milysec.com) company.

## MCP server

```bash
npx milypay mcp
```

Claude Desktop / Cursor (`mcp.json`):

```json
{
  "mcpServers": {
    "milypay": {
      "command": "npx",
      "args": ["-y", "milypay", "mcp"],
      "env": {
        "MILYPAY_HOST": "demo"
      }
    }
  }
}
```

| Env | Meaning |
|-----|---------|
| `MILYPAY_HOST=demo` | Free host (default when no wallet) |
| `MILYPAY_HOST=api` | Paid `api.milypay.xyz` |
| `MILYPAY_PRIVATE_KEY` | Solana secret for x402 payments |

**Tools:** `list_services`, `lookup_abn`, `lookup_acn`, `search_business`, `lookup_company`, `search_company`, `company_report`, `address_validate`, `address_search`, `address_geocode`, `lookup_super`, `weather`, `lookup_bsb`, `search_bsb`, `postage`, `transit_regions`, `transit_vehicles`, `transit_trip_updates`, `transit_alerts`, `transit_summary`, `call`, `whoami`

## Paying on Base (eip155:8453)

```bash
export MILYPAY_EVM_PRIVATE_KEY=0x...   # Base wallet holding USDC or AUDM
npx milypay --api --network base abn 55695484756              # USDC (EIP-3009, gasless)
npx milypay --api --network base --asset AUDM abn 55695484756 # AUDM (Permit2 + gasless EIP-2612 permit)
```

Env equivalents: `MILYPAY_NETWORK=base`, `MILYPAY_ASSET=USDC|AUDM`, `MILYPAY_BASE_RPC_URL` (default
`https://mainnet.base.org`, used to read the AUDM permit nonce). With only an EVM key the CLI and MCP
server pay on Base automatically; with both keys Solana stays the default. Per-call cap: 50 whole tokens.

## Security-interest & vehicle encumbrance searches

```bash
npx milypay --demo ppsr sample
npx milypay ppsr organisation 004028077
npx milypay ppsr serial 6FPAAAJG307K12345
npx milypay ppsr registration 202401010001234
```

## Discovery

- A2A Agent Card: `https://milypay.xyz/.well-known/agent-card.json`
- MCP Server Card: `https://milypay.xyz/.well-known/mcp/server-card.json`
- Hosted MCP (Streamable HTTP, free demo): `https://milypay.xyz/api/mcp`
