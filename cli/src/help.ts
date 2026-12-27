/** Working examples, verified against the free demo host (except paid --api lines). */
const DEMO_BASE = "https://milypay.xyz";
const API_BASE = "https://api.milypay.xyz";
const DOCS = "https://milypay.xyz/agents.md";

export const EXAMPLES = `
Examples:
  milypay --demo abn 55695484756
  milypay acn 695484756
  milypay company 695484756
  milypay company Milysec
  milypay business search Milysec
  milypay company-extract search Milysec
  milypay company-extract company 695484756
  milypay bsb 062-000
  milypay weather "1 Collins St, Melbourne VIC 3000"
  milypay plates ONESOL --state WA
  milypay --demo ppsr sample
  milypay ppsr organisation 004028077
  milypay postage --from 3000 --to 2000 --weight 1 --length 20 --width 15 --height 10
  milypay cpi
  milypay transit vic alerts
  milypay check postcode 3000

  # company extract by name: search → NNI (ACN) → details → purchase
  milypay company-extract search Milysec
  milypay company-extract company 695484756
  milypay --api asic purchase 695484756 --type current    # paid

  # force the free demo host (no wallet)
  milypay --demo bsb 062-000

  # paid API on Base (AUDM)
  export MILYPAY_EVM_PRIVATE_KEY=0x...
  milypay --api --network base --asset AUDM bsb 062-000

  # paid API on Solana
  export MILYPAY_PRIVATE_KEY=<base58 secret>
  milypay --api bsb 062-000

  milypay help company-extract     # per-command help (also: milypay company-extract --help)
`.trim();

export function usage(version: string): string {
  return `
milypay v${version} — Australian data CLI (x402)

Usage:
  milypay <command> [args] [flags]

Commands:
  mcp                              Start MCP server (stdio) for Claude/Cursor
  services                         List endpoints + prices
  call <path>                      Raw path, e.g. /au-business/abn/55695484756
  abn <abn>                        Business by ABN
  acn <acn>                        Business by ACN
  business search <name>           ABN name search
  company <acn|abn|name>           Company lookup (9 digits → ACN, 11 → ABN, else name search)
  deregistered <name>              Deregistered companies by name
  business-names [registered|cancelled] <abn|name>
                                   Business names held by an ABN, or name search
  company-report <acn>             Official Australian company extract ($12 on paid API)
  address validate|search|geocode <q>
  super <abn>                      Super fund by ABN
  weather <address>                Forecast for an Australian address
  weather --lat <n> --lng <n>
  bsb <bsb>                        BSB lookup (012-002 or 012002)
  bsb search <query>               Search BSBs
  plates <combo> [--state VIC|WA|ALL] [--vehicle car|motorcycle|trailer]
                                   Number plate availability ($0.01, ALL $0.05)
  ppsr [sample|organisation|serial|registration|status|certificate] …
                                   Australian security-interest & vehicle encumbrance searches
  postage --from <pc> --to <pc> --weight <kg> [--length --width --height]
  postage --country <cc> --weight <kg>
  abs dataflows [q] | abs dataflow <id> | abs data <flow> --key <k> [--start p] [--max-series n]
  cpi [startPeriod]                Headline CPI (ABS)
  transit regions | transit <region> vehicles|trips|alerts|summary [--limit n --route r --stop s]
  nem [region] | energy notices [n] | energy catalogue
  phone <number>                   Phone line intel
  check <postcode|reverse|suburb|activity|company-name|business-name|sanctions|director-id|tfn|email> <value>
  company-extract                  Company extract catalogue (test mode)
  company-extract search <name>    Organisation search (returns NNIs)
  company-extract company|business <nni>  Details + purchasable flags
  company-extract purchase <nni> [--kind company|business] [--type current|historical]   (paid, POST)
  company-extract status <id> --token <t>  Extract status (buyer token from purchase)
  company-extract extract <id> --token <t> [--pdf] [--out file.pdf]
  status | stats                   Service health / usage
  fund|moneygram [status|session]  Wallet funding (pre-x402)
  domains check|quote <name>       DNS availability / quote
  rides quote|eta|products …       Ride-hail estimates (quote-only)
  whoami                           Show configured wallet
  ring address                     Your private-payment identity + shielded address (beta)
  ring balance [--asset USDC]      Private ring balances + public SOL
  ring shield <amount> [--asset USDC|AUDD] [--simulate]   Public -> private (spends funds unless --simulate)
  ring unshield <amount> [--asset USDC|AUDD] [--to <addr>] Private -> public
  ring init-asset AUDD             Simulate the first AUDD deposit (creates the AUDD interface; nothing sent)
  help [command]                   This help, or help for one command

MCP (Claude / Cursor):
  {
    "mcpServers": {
      "milypay": {
        "command": "npx",
        "args": ["-y", "milypay", "mcp"],
        "env": { "MILYPAY_HOST": "demo" }
      }
    }
  }
  Paid: set MILYPAY_PRIVATE_KEY and MILYPAY_HOST=api

Flags:
  --demo          Force free host (${DEMO_BASE})
  --api           Force paid host (${API_BASE}) — needs wallet
  --base <url>    Custom API base
  --rpc <url>     Solana RPC for x402 payments
  --network base  Pay on Base mainnet (eip155:8453) with MILYPAY_EVM_PRIVATE_KEY
  --asset AUDM    Base asset: USDC (default, EIP-3009) or AUDM (Permit2, gasless permit)
  --rail ring     Pay privately (beta; confidential, not anonymous;
                  Node >= 22.12 + optional @milypay/ring). --ring-asset USDC|AUDD
  --json, -j      Pretty JSON (default for data commands)
  --quiet, -q     Suppress stderr progress
  -h, --help
  -V, --version

Wallet (paid API):
  export MILYPAY_PRIVATE_KEY=<base58 secret>
  # aliases: MILYPAY_SECRET, SOLANA_PAYER_SECRET, SOLANA_PRIVATE_KEY
  export MILYPAY_EVM_PRIVATE_KEY=0x<64 hex>   # Base (USDC / AUDM); MILYPAY_NETWORK=base if both keys

Defaults:
  • Wallet set  → ${API_BASE} (pay per call in AUDD/USDC/…)
  • No wallet   → ${DEMO_BASE} (free, rate-limited)

${EXAMPLES}

Docs: ${DOCS}
`.trim();
}

export const HELP_ALIASES: Record<string, string> = {
  plate: "plates",
  "au-ppsr": "ppsr",
  asic: "company-extract",
  "asic-extract": "company-extract",
  bn: "business-names",
  extract: "company-report",
  ls: "services",
  list: "services",
  get: "call",
  moneygram: "fund",
  help: "help",
};

function block(title: string, body: string): string {
  return `${title}\n\n${body.trim()}`;
}

const COMMAND_HELP: Record<string, string> = {
  ppsr: block(
    "milypay ppsr — Australian personal property security-interest & vehicle encumbrance searches",
    `Usage:
  milypay ppsr                                  # free catalogue
  milypay ppsr sample                           # free fictional example responses
  milypay ppsr organisation <acn|abn>           # organisation grantor search ($7.50)
  milypay ppsr organisation --arbn <9d>         # or --arsn <9d>
  milypay ppsr serial <vin>                     # 17-character VIN search ($7.50)
  milypay ppsr serial <id> --type chassis|hin|aircraft
  milypay ppsr registration <15-digit-number>   # registration lookup ($7.50)
  milypay ppsr status <searchId> --token <t>    # poll 202 search (free with token)
  milypay ppsr certificate <searchId> <cert> --token <t> [--out cert.pdf]

Individual grantor searches are not offered.

Examples:
  milypay --demo ppsr sample
  milypay ppsr organisation 004028077
  milypay ppsr serial 6FPAAAJG307K12345
  milypay ppsr registration 202401010001234`,
  ),
  abn: block(
    "milypay abn — business by ABN",
    `Usage:
  milypay abn <abn>

Examples:
  milypay --demo abn 55695484756
  milypay abn 55 695 484 756`,
  ),
  acn: block(
    "milypay acn — business by ACN",
    `Usage:
  milypay acn <acn>

Examples:
  milypay --demo acn 695484756
  milypay acn 695 484 756`,
  ),
  business: block(
    "milypay business — ABN name search (or abn/acn aliases)",
    `Usage:
  milypay business search <name>
  milypay business abn <abn>
  milypay business acn <acn>

Examples:
  milypay --demo business search Milysec
  milypay business abn 55695484756`,
  ),
  company: block(
    "milypay company — company lookup by ACN, ABN, or name",
    `Usage:
  milypay company <acn|abn|name>

9 digits are treated as an ACN, 11 as an ABN, anything else as a name search.

Examples:
  milypay --demo company 695484756
  milypay company 55 695 484 756
  milypay company Milysec`,
  ),
  "company-extract": block(
    "milypay company-extract — Australian company extract (test mode)",
    `Usage:
  milypay company-extract
  milypay company-extract search <name>
  milypay company-extract company <nni>
  milypay company-extract business <nni>
  milypay company-extract purchase <nni> [--kind company|business] [--type current|historical]
  milypay company-extract status <id> --token <t>
  milypay company-extract extract <id> --token <t> [--pdf] [--out file.pdf]

Look up a company by name, take the NNI (the ACN for companies), then inspect or buy:

  milypay --demo company-extract search Milysec
  milypay --demo company-extract company 695484756
  milypay --api company-extract purchase 695484756 --type current    # paid
  milypay company-extract status <id> --token <t>
  milypay company-extract extract <id> --token <t> --out extract.pdf

Search and details work on the free demo host. Purchase is always paid.
Test-mode extract contents are dummy data.`,
  ),
  "company-report": block(
    "milypay company-report — official Australian company extract",
    `Usage:
  milypay company-report <acn>

Examples:
  milypay --demo company-report 695484756
  milypay --api company-report 695484756    # $12 on the paid API`,
  ),
  bsb: block(
    "milypay bsb — BSB lookup or search",
    `Usage:
  milypay bsb <bsb>
  milypay bsb search <query>

Examples:
  milypay --demo bsb 062-000
  milypay bsb 062000
  milypay bsb search "Martin Place"`,
  ),
  weather: block(
    "milypay weather — forecast for an Australian address or coordinate",
    `Usage:
  milypay weather <address>
  milypay weather --lat <n> --lng <n>

Examples:
  milypay --demo weather "1 Collins St, Melbourne VIC 3000"
  milypay weather --lat -37.81 --lng 144.96`,
  ),
  plates: block(
    "milypay plates — number plate availability",
    `Usage:
  milypay plates <combination> [--state VIC|WA|ALL] [--vehicle car|motorcycle|trailer]

Examples:
  milypay --demo plates ONESOL --state WA
  milypay plates ONESOL --state ALL
  milypay plates 1SOL --state WA --vehicle motorcycle

WA is the reliable live checker. VIC may fail if the state's site shows a bot check
(you are not charged when the lookup is blocked). Other states return 501 before payment.`,
  ),
  postage: block(
    "milypay postage — parcel rates and service options",
    `Usage:
  milypay postage --from <postcode> --to <postcode> --weight <kg> [--length --width --height]
  milypay postage --country <cc> --weight <kg> [--length --width --height]

Domestic parcels need length, width and height (cm).

Examples:
  milypay --demo postage --from 3000 --to 2000 --weight 1 --length 20 --width 15 --height 10
  milypay postage --country NZ --weight 1 --length 20 --width 15 --height 10`,
  ),
  cpi: block(
    "milypay cpi — headline CPI (ABS)",
    `Usage:
  milypay cpi [startPeriod]

Examples:
  milypay --demo cpi
  milypay cpi 2024`,
  ),
  transit: block(
    "milypay transit — live GTFS-RT feeds",
    `Usage:
  milypay transit regions
  milypay transit <seq|sa|vic|nsw> vehicles|trips|alerts|summary [--limit n --route r --stop s --mode m]

Examples:
  milypay --demo transit regions
  milypay transit vic alerts
  milypay transit seq vehicles --limit 10
  milypay transit vic summary --mode tram`,
  ),
  check: block(
    "milypay check — verification checks",
    `Usage:
  milypay check <postcode|reverse|suburb|activity|company-name|business-name|sanctions|director-id|tfn|email> <value>
  milypay check reverse <lat> <lng>
  milypay check catalogue

Examples:
  milypay --demo check postcode 3000
  milypay check suburb Melbourne
  milypay check company-name Milysec
  milypay check reverse -37.81 144.96`,
  ),
  services: block(
    "milypay services — list endpoints and prices",
    `Usage:
  milypay services

Examples:
  milypay --demo services`,
  ),
  call: block(
    "milypay call — raw path",
    `Usage:
  milypay call <path>

Examples:
  milypay --demo call /au-business/abn/55695484756
  milypay call /au-bsb/062-000`,
  ),
  whoami: block(
    "milypay whoami — show the configured wallet",
    `Usage:
  milypay whoami`,
  ),
  address: block(
    "milypay address — G-NAF validate, search, or geocode",
    `Usage:
  milypay address validate|search|geocode <query>

Examples:
  milypay --demo address validate "1 Collins St, Melbourne VIC 3000"
  milypay address geocode "1 Collins St, Melbourne VIC 3000"`,
  ),
  super: block(
    "milypay super — super fund by ABN",
    `Usage:
  milypay super <abn>

Examples:
  milypay --demo super 55695484756`,
  ),
  abs: block(
    "milypay abs — ABS SDMX dataflows",
    `Usage:
  milypay abs dataflows [query]
  milypay abs dataflow <id>
  milypay abs data <flow> --key <k> [--start p] [--max-series n]

Examples:
  milypay --demo abs dataflows CPI
  milypay abs data CPI --key 1.10001.10.50.Q --start 2024`,
  ),
  mcp: block(
    "milypay mcp — start the MCP server (stdio)",
    `Usage:
  milypay mcp
  milypay --demo mcp

Paid: set MILYPAY_PRIVATE_KEY and MILYPAY_HOST=api (or pass --api).`,
  ),
  fund: block(
    "milypay fund — wallet funding (pre-x402)",
    `Usage:
  milypay fund status
  milypay fund session [on-ramp|off-ramp]`,
  ),
  ring: block(
    "milypay ring — private payments (beta)",
    `Usage:
  milypay ring address
  milypay ring balance [--asset USDC]
  milypay ring shield <amount> [--asset USDC|AUDD] [--simulate]
  milypay ring unshield <amount> [--asset USDC|AUDD] [--to <addr>]
  milypay ring init-asset AUDD`,
  ),
  status: block(
    "milypay status — service health",
    `Usage:
  milypay status
  milypay stats`,
  ),
  stats: block(
    "milypay stats — usage stats",
    `Usage:
  milypay stats
  milypay status`,
  ),
  domains: block(
    "milypay domains — DNS availability / quote",
    `Usage:
  milypay domains check <name>
  milypay domains quote <name> [years]

Examples:
  milypay --demo domains check example.com`,
  ),
  rides: block(
    "milypay rides — ride-hail estimates (quote-only, no booking)",
    `Usage:
  milypay rides products <lat> <lng>
  milypay rides eta <start_lat> <start_lng>
  milypay rides quote <start_lat> <start_lng> <end_lat> <end_lng>

Examples:
  milypay rides quote -33.87 151.21 -33.90 151.20`,
  ),
  phone: block(
    "milypay phone — phone line intel",
    `Usage:
  milypay phone <number>

Examples:
  milypay phone 0412345678`,
  ),
  nem: block(
    "milypay nem — AEMO NEM wholesale prices",
    `Usage:
  milypay nem [region]

Examples:
  milypay --demo nem
  milypay nem VIC`,
  ),
  energy: block(
    "milypay energy — AEMO notices or catalogue",
    `Usage:
  milypay energy notices [n]
  milypay energy catalogue`,
  ),
  deregistered: block(
    "milypay deregistered — deregistered companies by name",
    `Usage:
  milypay deregistered <name>

Examples:
  milypay --demo deregistered Milysec`,
  ),
  "business-names": block(
    "milypay business-names — names held by an ABN, or a name search",
    `Usage:
  milypay business-names [registered|cancelled] <abn|name>

Examples:
  milypay --demo business-names 55695484756
  milypay business-names registered Milysec`,
  ),
};

/** Documented top-level commands. `main()` in index.ts must dispatch every name here except mcp/help. */
export const HELP_COMMANDS = Object.freeze(Object.keys(COMMAND_HELP));

/** Help text for a command, or a fallback to global usage. */
export function commandHelp(raw: string, version: string): string {
  const key = HELP_ALIASES[raw.toLowerCase()] ?? raw.toLowerCase();
  if (key === "help") return usage(version);
  const body = COMMAND_HELP[key];
  if (!body) return `Unknown command: ${raw}\n\n${usage(version)}`;
  return body;
}

type HelpArgs = { help: boolean; _: string[] };

/**
 * Returns help text when the argv is a help request, otherwise null.
 * `milypay --help`, `milypay help [cmd]`, and `milypay <cmd> --help` are supported.
 */
export function resolveHelp(args: HelpArgs, version: string): string | null {
  const cmd = args._[0];
  if (args.help && cmd && cmd !== "help") return commandHelp(cmd, version);
  if (!cmd || cmd === "help") {
    const topic = cmd === "help" ? args._[1] : undefined;
    return topic ? commandHelp(topic, version) : usage(version);
  }
  return null;
}
