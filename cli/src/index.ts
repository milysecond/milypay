#!/usr/bin/env node
import { API_BASE, DEMO_BASE, DOCS, SERVICES } from "./services.js";
import { getJson, postJson, type ClientOptions, type HostMode } from "./client.js";
import { writeFileSync } from "node:fs";
import { loadWallet, walletHelp } from "./wallet.js";
import { choosePayNetwork, loadEvmWallet } from "./evm.js";
import { startMcpServer } from "./mcp.js";
import { VERSION } from "./version.js";
import { ringBalance, ringShield, ringStatus, ringUnshield } from "./ring.js";
import { platesPath, splitPlateArgs } from "./plates.js";
import { businessNamesPath, companyPath, deregisteredPath } from "./company-data.js";

type Args = {
  _: string[];
  host: HostMode;
  base?: string;
  json: boolean;
  quiet: boolean;
  help: boolean;
  version: boolean;
  rpc?: string;
  rail?: "x402" | "ring";
  ringAsset?: string;
  network?: string;
  asset?: string;
};

function parseArgs(argv: string[]): Args {
  const out: Args = {
    _: [],
    host: "auto",
    json: false,
    quiet: false,
    help: false,
    version: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--version" || a === "-V") out.version = true;
    else if (a === "--json" || a === "-j") out.json = true;
    else if (a === "--quiet" || a === "-q") out.quiet = true;
    else if (a === "--demo") out.host = "demo";
    else if (a === "--api") out.host = "api";
    else if (a === "--base" || a === "--base-url") {
      out.base = argv[++i];
      out.host = "api"; // custom base treated as paid-capable
    } else if (a === "--rpc") out.rpc = argv[++i];
    else if (a === "--rail") {
      const r = String(argv[++i] || "").toLowerCase();
      if (r !== "ring" && r !== "x402") throw new Error("--rail must be ring or x402");
      out.rail = r as "ring" | "x402";
    } else if (a === "--ring-asset") out.ringAsset = String(argv[++i] || "").toUpperCase();
    else if (a === "--network") {
      const n = String(argv[++i] || "").toLowerCase();
      if (n !== "base" && n !== "solana") throw new Error("--network must be base or solana");
      out.network = n;
    } else if (a === "--asset") out.asset = String(argv[++i] || "").toUpperCase();
    else if (a === "--") {
      out._.push(...argv.slice(i + 1));
      break;
    }
    // Everything else (subcommand flags like --from/--limit, negative numbers like -33.87)
    // is passed through positionally; each subcommand parses its own flags.
    else out._.push(a);
  }
  return out;
}

function print(data: unknown, asJson: boolean) {
  if (asJson || typeof data !== "string") {
    process.stdout.write(JSON.stringify(data, null, 2) + "\n");
  } else {
    process.stdout.write(data + "\n");
  }
}

function usage(): string {
  return `
milypay v${VERSION} — Australian data CLI (x402)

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
  company-report <acn>             Official Australian company extract (A$18 current, A$30 historical on the paid API)
  address validate|search|geocode <q>
  super <abn>                      Super fund by ABN
  weather <address>                Forecast for an Australian address
  weather --lat <n> --lng <n>
  bsb <bsb>                        BSB lookup (012-002 or 012002)
  bsb search <query>               Search BSBs
  plates <combo> [--state VIC|WA|ALL] [--vehicle car|motorcycle|trailer]
                                   Number plate availability ($0.01, ALL $0.05)
  postage --from <pc> --to <pc> --weight <kg> [--length --width --height]
  postage --country <cc> --weight <kg>
  abs dataflows [q] | abs dataflow <id> | abs data <flow> --key <k> [--start p] [--max-series n]
  cpi [startPeriod]                Headline CPI (ABS)
  transit regions | transit <region> vehicles|trips|alerts|summary [--limit n --route r --stop s]
  nem [region] | energy notices [n] | energy catalogue
  phone <number>                   Phone line intel
  check <postcode|reverse|suburb|activity|company-name|business-name|sanctions|director-id|tfn|email> <value>
  asic                             Australian company extract catalogue (test mode)
  asic search <name>               Organisation search (returns NNIs)
  asic company|business <nni>      Details + purchasable flags
  asic purchase <nni> [--kind company|business] [--type current|historical]   (paid, POST)
  asic status <id> --token <t>     Extract status (buyer token from purchase)
  asic extract <id> --token <t> [--pdf] [--out file.pdf]
  status | stats                   Service health / usage
  fund|moneygram [status|session]  MoneyGram wallet funding (pre-x402)
  domains check|quote <name>       DNS availability / quote
  rides quote|eta|products …       Uber estimates (quote-only)
  whoami                           Show configured wallet
  ring address                     Your Helius Rings identity + shielded address (beta)
  ring balance [--asset USDC]      Private ring balances + public SOL
  ring shield <amount> [--asset USDC|AUDD] [--simulate]   Public -> private (spends funds unless --simulate)
  ring unshield <amount> [--asset USDC|AUDD] [--to <addr>] Private -> public
  ring init-asset AUDD             Simulate the first AUDD deposit (creates the AUDD interface; nothing sent)
  help                             This help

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
  --rail ring     Pay privately with Helius Rings (beta; confidential, not anonymous;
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

Docs: ${DOCS}
`.trim();
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

function clientOpts(args: Args): ClientOptions {
  return {
    host: args.host,
    baseUrl: args.base,
    rpcUrl: args.rpc,
    quiet: args.quiet,
    rail: args.rail ?? (process.env.MILYPAY_RAIL === "ring" ? "ring" : undefined),
    ringAsset: args.ringAsset,
    network: args.network,
    asset: args.asset,
  };
}

async function cmdServices() {
  const rows = SERVICES.map((s) => ({
    id: s.id,
    method: s.method,
    path: s.path,
    priceAUD: s.price,
    description: s.description,
  }));
  print(rows, true);
}

async function cmdCall(path: string, args: Args) {
  const data = await getJson(path.startsWith("/") ? path : `/${path}`, clientOpts(args));
  print(data, true);
}

async function cmdAbn(abn: string, args: Args) {
  const a = digitsOnly(abn);
  if (a.length !== 11) throw new Error("ABN must be 11 digits");
  print(await getJson(`/au-business/abn/${a}`, clientOpts(args)), true);
}

async function cmdAcn(acn: string, args: Args) {
  const a = digitsOnly(acn);
  if (a.length !== 9) throw new Error("ACN must be 9 digits");
  print(await getJson(`/au-business/acn/${a}`, clientOpts(args)), true);
}

async function cmdBusinessSearch(name: string, args: Args) {
  const q = new URLSearchParams({ name });
  print(await getJson(`/au-business/search?${q}`, clientOpts(args)), true);
}

async function cmdCompany(input: string, args: Args) {
  print(await getJson(companyPath(input), clientOpts(args)), true);
}

async function cmdCompanyReport(acn: string, args: Args) {
  const a = digitsOnly(acn);
  if (a.length !== 9) throw new Error("ACN must be 9 digits");
  print(await getJson(`/au-company-report?acn=${a}`, clientOpts(args)), true);
}

async function cmdAddress(sub: string, q: string, args: Args) {
  const map: Record<string, string> = {
    validate: "validate",
    search: "search",
    geocode: "geocode",
  };
  const op = map[sub];
  if (!op) throw new Error("address subcommand: validate | search | geocode");
  const qs = new URLSearchParams({ q });
  print(await getJson(`/au-address/${op}?${qs}`, clientOpts(args)), true);
}

async function cmdSuper(abn: string, args: Args) {
  const a = digitsOnly(abn);
  if (a.length !== 11) throw new Error("ABN must be 11 digits");
  print(await getJson(`/au-super/abn/${a}`, clientOpts(args)), true);
}

async function cmdWeather(rest: string[], args: Args) {
  const qs = new URLSearchParams();
  // parse --lat --lng from rest
  const positional: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--lat") qs.set("lat", rest[++i]);
    else if (rest[i] === "--lng" || rest[i] === "--lon") qs.set("lng", rest[++i]);
    else if (rest[i] === "--days") qs.set("days", rest[++i]);
    else positional.push(rest[i]);
  }
  if (!qs.has("lat") && positional.length) qs.set("q", positional.join(" "));
  if (!qs.has("q") && !(qs.has("lat") && qs.has("lng"))) {
    throw new Error("weather needs an address or --lat/--lng");
  }
  print(await getJson(`/au-weather?${qs}`, clientOpts(args)), true);
}

async function cmdBsb(rest: string[], args: Args) {
  if (rest[0] === "search") {
    const q = rest.slice(1).join(" ");
    if (!q) throw new Error("bsb search <query>");
    print(await getJson(`/au-bsb/search?${new URLSearchParams({ q })}`, clientOpts(args)), true);
    return;
  }
  const raw = rest[0];
  if (!raw) throw new Error("bsb <number>");
  const bsb = raw.includes("-") ? raw : `${raw.slice(0, 3)}-${raw.slice(3)}`;
  print(await getJson(`/au-bsb/${encodeURIComponent(bsb)}`, clientOpts(args)), true);
}

async function cmdPostage(rest: string[], args: Args) {
  const qs = new URLSearchParams();
  for (let i = 0; i < rest.length; i++) {
    const k = rest[i];
    if (k === "--from") qs.set("from", rest[++i]);
    else if (k === "--to") qs.set("to", rest[++i]);
    else if (k === "--weight") qs.set("weight", rest[++i]);
    else if (k === "--length") qs.set("length", rest[++i]);
    else if (k === "--width") qs.set("width", rest[++i]);
    else if (k === "--height") qs.set("height", rest[++i]);
    else if (k === "--country") qs.set("country", rest[++i]);
    else throw new Error(`Unknown postage flag: ${k}`);
  }
  if (!qs.has("weight")) throw new Error("postage requires --weight <kg>");
  if (!qs.has("country") && !(qs.has("from") && qs.has("to"))) {
    throw new Error("postage requires --from/--to or --country");
  }
  print(await getJson(`/au-postage?${qs}`, clientOpts(args)), true);
}

function flagValue(rest: string[], name: string): string | undefined {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
}

function positionals(rest: string[], valueFlags: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    if (valueFlags.includes(rest[i])) {
      i++;
      continue;
    }
    if (rest[i].startsWith("--")) continue;
    out.push(rest[i]);
  }
  return out;
}

async function cmdAsic(rest: string[], args: Args) {
  const sub = String(rest[0] || "catalogue").toLowerCase();
  const tail = rest.slice(1);
  const pos = positionals(tail, ["--token", "--kind", "--type", "--out"]);
  const o = clientOpts(args);
  if (sub === "catalogue" || sub === "catalog") {
    print(await getJson(`/au-asic-extract`, o), true);
    return;
  }
  if (sub === "search") {
    const name = pos.join(" ");
    if (!name) throw new Error("Usage: milypay asic search <name>");
    print(await getJson(`/au-asic-extract/search?${new URLSearchParams({ name })}`, o), true);
    return;
  }
  if (sub === "company" || sub === "business") {
    const nni = digitsOnly(pos[0] || "");
    if (!nni) throw new Error(`Usage: milypay asic ${sub} <nni>`);
    print(await getJson(`/au-asic-extract/${sub}/${nni}`, o), true);
    return;
  }
  if (sub === "purchase" || sub === "buy") {
    const nni = digitsOnly(pos[0] || "");
    if (!nni) throw new Error("Usage: milypay asic purchase <nni> [--kind company|business] [--type current|historical]");
    const kind = (flagValue(tail, "--kind") || "company").toLowerCase();
    const type = (flagValue(tail, "--type") || "current").toLowerCase();
    print(await postJson(`/au-asic-extract/purchase`, { nni, kind, type }, o), true);
    return;
  }
  if (sub === "status" || sub === "extract" || sub === "download") {
    const id = digitsOnly(pos[0] || "");
    const token = flagValue(tail, "--token") || process.env.MILYPAY_EXTRACT_TOKEN;
    if (!id || !token) {
      throw new Error(`Usage: milypay asic ${sub} <extractId> --token <buyer token from purchase>`);
    }
    const qs = new URLSearchParams({ token });
    if (sub === "status") {
      print(await getJson(`/au-asic-extract/status/${id}?${qs}`, o), true);
      return;
    }
    const out = flagValue(tail, "--out");
    if (tail.includes("--pdf") || out) qs.set("pdf", "1");
    const data = (await getJson(`/au-asic-extract/extract/${id}?${qs}`, o)) as Record<string, unknown>;
    if (out && typeof data.pdfBase64 === "string") {
      writeFileSync(out, Buffer.from(data.pdfBase64, "base64"));
      delete data.pdfBase64;
      data.savedPdf = out;
    }
    print(data, true);
    return;
  }
  throw new Error("Usage: milypay asic [search|company|business|purchase|status|extract] …");
}

async function cmdRing(rest: string[], args: Args) {
  const sub = String(rest[0] || "address").toLowerCase();
  const asset = String(flagValue(rest, "--asset") || args.ringAsset || "USDC").toUpperCase();
  if (asset !== "USDC" && asset !== "AUDD" && sub !== "address" && sub !== "status") {
    throw new Error("ring assets: USDC or AUDD");
  }
  const amount = rest[1] && !rest[1].startsWith("--") ? rest[1] : undefined;
  switch (sub) {
    case "address":
    case "status":
      print(await ringStatus(), true);
      return;
    case "balance":
      print(await ringBalance(flagValue(rest, "--asset")), true);
      return;
    case "shield":
      if (!amount) throw new Error("ring shield <amount> [--asset USDC|AUDD] [--simulate]");
      print(await ringShield(amount, asset, rest.includes("--simulate")), true);
      return;
    case "unshield":
      if (!amount) throw new Error("ring unshield <amount> [--asset USDC|AUDD] [--to <addr>]");
      print(await ringUnshield(amount, asset, flagValue(rest, "--to")), true);
      return;
    case "init-asset": {
      const a = String(rest[1] || "AUDD").toUpperCase();
      // Always simulated here: a real first deposit spends funds (rent + deposit) and needs an explicit shield.
      print(await ringShield(flagValue(rest, "--amount") || "0.01", a, true), true);
      return;
    }
    default:
      throw new Error("ring address|balance|shield|unshield|init-asset");
  }
}

async function main() {
  // MCP takes over stdio — handle before any other stdout writes
  const rawArgv = process.argv.slice(2);
  if (rawArgv[0] === "mcp") {
    // Optional host flags before attach
    for (let i = 1; i < rawArgv.length; i++) {
      if (rawArgv[i] === "--demo") process.env.MILYPAY_HOST = "demo";
      else if (rawArgv[i] === "--api") process.env.MILYPAY_HOST = "api";
      else if ((rawArgv[i] === "--base" || rawArgv[i] === "--base-url") && rawArgv[i + 1]) {
        process.env.MILYPAY_BASE_URL = rawArgv[++i];
      } else if (rawArgv[i] === "--rpc" && rawArgv[i + 1]) {
        process.env.SOLANA_RPC_URL = rawArgv[++i];
      }
    }
    await startMcpServer();
    return;
  }

  const args = parseArgs(rawArgv);
  if (args.version) {
    print(VERSION, false);
    return;
  }
  if (args.help || args._.length === 0) {
    process.stdout.write(usage() + "\n");
    return;
  }

  const [cmd, ...rest] = args._;

  switch (cmd) {
    case "help":
      process.stdout.write(usage() + "\n");
      break;
    case "services":
    case "ls":
    case "list":
      await cmdServices();
      break;
    case "call":
    case "get":
      if (!rest[0]) throw new Error("call <path>");
      await cmdCall(rest[0], args);
      break;
    case "abn":
      if (!rest[0]) throw new Error("abn <abn>");
      await cmdAbn(rest[0], args);
      break;
    case "acn":
      if (!rest[0]) throw new Error("acn <acn>");
      await cmdAcn(rest[0], args);
      break;
    case "business":
      if (rest[0] === "search") {
        if (!rest[1]) throw new Error("business search <name>");
        await cmdBusinessSearch(rest.slice(1).join(" "), args);
      } else if (rest[0] === "abn" && rest[1]) await cmdAbn(rest[1], args);
      else if (rest[0] === "acn" && rest[1]) await cmdAcn(rest[1], args);
      else throw new Error("business search <name> | business abn <abn> | business acn <acn>");
      break;
    case "company":
      if (!rest[0]) throw new Error("company <acn|name>");
      await cmdCompany(rest.join(" "), args);
      break;
    case "deregistered":
      if (!rest[0]) throw new Error("deregistered <name>");
      print(await getJson(deregisteredPath(rest.join(" ")), clientOpts(args)), true);
      break;
    case "business-names":
    case "bn":
      if (!rest[0]) throw new Error("business-names [registered|cancelled] <abn|name>");
      print(await getJson(businessNamesPath(rest), clientOpts(args)), true);
      break;
    case "company-report":
    case "extract":
      if (!rest[0]) throw new Error("company-report <acn>");
      await cmdCompanyReport(rest[0], args);
      break;
    case "address":
      if (!rest[0] || !rest[1]) throw new Error("address validate|search|geocode <query>");
      await cmdAddress(rest[0], rest.slice(1).join(" "), args);
      break;
    case "super":
      if (!rest[0]) throw new Error("super <abn>");
      await cmdSuper(rest[0], args);
      break;
    case "weather":
      await cmdWeather(rest, args);
      break;
    case "bsb":
      await cmdBsb(rest, args);
      break;
    case "postage":
      await cmdPostage(rest, args);
      break;
    case "ring":
      await cmdRing(rest, args);
      break;
    case "whoami": {
      const w = loadWallet();
      const e = loadEvmWallet();
      if (!w && !e) {
        process.stderr.write(walletHelp() + "\n");
        process.exitCode = 1;
        break;
      }
      print(
        {
          address: w?.address ?? null,
          source: w?.source ?? null,
          base: e ? { address: e.address, source: e.source, network: "eip155:8453" } : null,
          payNetwork: choosePayNetwork(Boolean(w), Boolean(e), args.network),
          api: API_BASE,
          demo: DEMO_BASE,
        },
        true,
      );
      break;
    }
    case "abs": {
      const sub = String(args._[1] || "").toLowerCase();
      if (sub === "dataflows" || sub === "search" || sub === "list") {
        const q = args._.slice(2).join(" ");
        const qs = q ? `?q=${encodeURIComponent(q)}` : "";
        print(await getJson(`/au-abs/dataflows${qs}`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "dataflow" || sub === "meta") {
        const id = String(args._[2] || "");
        if (!id) throw new Error("Usage: milypay abs dataflow <id>");
        print(await getJson(`/au-abs/dataflow/${encodeURIComponent(id)}`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "data") {
        const flow = String(args._[2] || "");
        if (!flow) throw new Error("Usage: milypay abs data <dataflow> [--key k] [--start period]");
        // parse optional flags from remaining
        let key = "";
        let start = "";
        let maxSeries = "";
        const rest = args._.slice(3);
        for (let i = 0; i < rest.length; i++) {
          if (rest[i] === "--key") key = String(rest[++i] || "");
          else if (rest[i] === "--start" || rest[i] === "--start-period") start = String(rest[++i] || "");
          else if (rest[i] === "--max-series") maxSeries = String(rest[++i] || "");
        }
        const qs = new URLSearchParams();
        if (key) qs.set("key", key);
        if (start) qs.set("startPeriod", start);
        if (maxSeries) qs.set("maxSeries", maxSeries);
        if (!key && !start) qs.set("startPeriod", "2020");
        const q = qs.toString();
        print(await getJson(`/au-abs/data/${encodeURIComponent(flow)}${q ? `?${q}` : ""}`, clientOpts(args)), args.json);
        break;
      }
      throw new Error("Usage: milypay abs dataflows|dataflow|data …");
    }
    case "cpi": {
      const start = args._[1] ? String(args._[1]) : "";
      const qs = start ? `?startPeriod=${encodeURIComponent(start)}` : "";
      print(await getJson(`/au-abs/cpi${qs}`, clientOpts(args)), args.json);
      break;
    }

    case "transit": {
      const sub = String(args._[1] || "").toLowerCase();
      if (sub === "regions" || sub === "list") {
        print(await getJson(`/au-transit/regions`, clientOpts(args)), args.json);
        break;
      }
      const region = sub;
      const feedRaw = String(args._[2] || "summary").toLowerCase();
      const feed =
        feedRaw === "trips" || feedRaw === "trip" || feedRaw === "trip-updates"
          ? "trip-updates"
          : feedRaw === "vehicle" || feedRaw === "vehicles"
            ? "vehicles"
            : feedRaw === "alert" || feedRaw === "alerts"
              ? "alerts"
              : feedRaw === "summary"
                ? "summary"
                : feedRaw;
      if (!region) throw new Error("Usage: milypay transit regions | transit <seq|sa|vic|nsw> vehicles|trips|alerts|summary [--mode m]");
      // optional --route --stop --limit from remaining
      let route = "";
      let stop = "";
      let limit = "";
      let mode = "";
      const rest = args._.slice(3);
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === "--route") route = String(rest[++i] || "");
        else if (rest[i] === "--stop") stop = String(rest[++i] || "");
        else if (rest[i] === "--limit") limit = String(rest[++i] || "");
        else if (rest[i] === "--mode") mode = String(rest[++i] || "");
      }
      const qs = new URLSearchParams();
      if (route) qs.set("routeId", route);
      if (stop) qs.set("stopId", stop);
      if (limit) qs.set("limit", limit);
      if (mode) qs.set("mode", mode);
      const q = qs.toString();
      print(
        await getJson(`/au-transit/${encodeURIComponent(region)}/${feed}${q ? `?${q}` : ""}`, clientOpts(args)),
        args.json,
      );
      break;
    }

    case "energy":
    case "nem": {
      const sub = String(args._[1] || "").toLowerCase();
      if (sub === "notices" || sub === "notice") {
        const lim = args._[2] != null ? String(args._[2]) : "";
        const q = lim ? `?limit=${encodeURIComponent(lim)}` : "";
        print(await getJson(`/au-energy/notices${q}`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "catalogue" || sub === "catalog" || sub === "products") {
        print(await getJson(`/au-energy`, clientOpts(args)), args.json);
        break;
      }
      if (!sub || sub === "all" || sub === "summary") {
        print(await getJson(`/au-energy/nem`, clientOpts(args)), args.json);
        break;
      }
      print(await getJson(`/au-energy/nem/${encodeURIComponent(sub)}`, clientOpts(args)), args.json);
      break;
    }

    case "phone":
        case "lookup-phone": {
          const num = String(args._[1] || "");
          if (!num) throw new Error("Usage: milypay phone +614****5678  (or 0412345678)");
          print(await getJson(`/au-phone?number=${encodeURIComponent(num)}`, clientOpts(args)), args.json);
          break;
        }

        case "domains":
    case "domain": {
      const sub = String(args._[1] || "check").toLowerCase();
      const name = String(args._[2] || args._[1] || "");
      if (sub === "catalogue" || sub === "catalog") {
        print(await getJson(`/domains`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "check" || (sub.includes(".") && !["check","quote","register"].includes(sub))) {
        const n = sub.includes(".") ? sub : name;
        if (!n || !n.includes(".")) throw new Error("Usage: milypay domains check example.com");
        print(await getJson(`/domains/check?name=${encodeURIComponent(n)}`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "quote") {
        if (!name.includes(".")) throw new Error("Usage: milypay domains quote example.com [years]");
        const years = args._[3] || "1";
        print(await getJson(`/domains/quote?name=${encodeURIComponent(name)}&years=${encodeURIComponent(String(years))}`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "register") {
        throw new Error("Register via paid API: POST /domains/register with x402 for quote chargeUsd");
      }
      throw new Error("Usage: milypay domains check|quote <name>");
    }

    case "rides":
    case "ride":
    case "uber": {
      const sub = String(args._[1] || "quote").toLowerCase();
      if (sub === "catalogue" || sub === "catalog") {
        print(await getJson(`/au-rides`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "products") {
        const lat = args._[2];
        const lng = args._[3];
        if (lat == null || lng == null) {
          throw new Error("Usage: milypay rides products <lat> <lng>");
        }
        print(
          await getJson(
            `/au-rides/products?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
            clientOpts(args),
          ),
          args.json,
        );
        break;
      }
      if (sub === "eta") {
        const slat = args._[2];
        const slng = args._[3];
        if (slat == null || slng == null) {
          throw new Error("Usage: milypay rides eta <start_lat> <start_lng>");
        }
        print(
          await getJson(
            `/au-rides/eta?start_lat=${encodeURIComponent(String(slat))}&start_lng=${encodeURIComponent(String(slng))}`,
            clientOpts(args),
          ),
          args.json,
        );
        break;
      }
      // quote: milypay rides quote slat slng elat elng
      // or milypay rides slat slng elat elng
      const off = sub === "quote" ? 2 : 1;
      const startLat = args._[off];
      const startLng = args._[off + 1];
      const endLat = args._[off + 2];
      const endLng = args._[off + 3];
      if (startLat == null || startLng == null || endLat == null || endLng == null) {
        throw new Error(
          "Usage: milypay rides quote <start_lat> <start_lng> <end_lat> <end_lng>",
        );
      }
      const qs = new URLSearchParams({
        start_lat: String(startLat),
        start_lng: String(startLng),
        end_lat: String(endLat),
        end_lng: String(endLng),
      });
      print(await getJson(`/au-rides/quote?${qs}`, clientOpts(args)), args.json);
      break;
    }

    case "fund":
    case "moneygram":
    case "ramp":
    case "mg": {
      const sub = String(args._[1] || "status").toLowerCase();
      if (sub === "status" || sub === "info" || sub === "catalogue") {
        print(await getJson(`/ramp/moneygram`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "session" || sub === "on" || sub === "on-ramp" || sub === "onramp" || sub === "off" || sub === "off-ramp" || sub === "offramp") {
        let mode = "on-ramp";
        if (sub === "off" || sub === "off-ramp" || sub === "offramp") mode = "off-ramp";
        // milypay fund session on-ramp|off-ramp
        const modeArg = String(args._[2] || "").toLowerCase();
        if (modeArg === "off" || modeArg === "off-ramp" || modeArg === "offramp") mode = "off-ramp";
        if (modeArg === "on" || modeArg === "on-ramp" || modeArg === "onramp") mode = "on-ramp";
        if (sub === "on" || sub === "on-ramp" || sub === "onramp") mode = "on-ramp";
        const data = await postJson(`/ramp/moneygram/session`, { mode }, clientOpts(args));
        print(data, args.json);
        const widget = (data as { widgetUrl?: string }).widgetUrl;
        if (widget && !args.quiet) {
          process.stderr.write(`\nOpen widget: ${widget}\nDemo UI: https://milypay.xyz/fund\n`);
        }
        break;
      }
      throw new Error("Usage: milypay fund status|session [on-ramp|off-ramp]");
    }

    case "status":
      print(await getJson(`/status`, clientOpts(args)), true);
      break;
    case "stats":
      print(await getJson(`/stats`, clientOpts(args)), true);
      break;

    case "asic":
    case "asic-extract": {
      await cmdAsic(args._.slice(1), args);
      break;
    }

    case "check":
    case "checkify": {
      const sub = String(args._[1] || "catalogue").toLowerCase();
      const arg = args._[2];
      if (sub === "catalogue" || sub === "status" || sub === "help") {
        print(await getJson(`/au-check`, clientOpts(args)), args.json);
        break;
      }
      if (sub === "reverse") {
        const lat = args._[2];
        const lng = args._[3];
        if (lat == null || lng == null) throw new Error("Usage: milypay check reverse <lat> <lng>");
        print(
          await getJson(
            `/au-check/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
            clientOpts(args),
          ),
          args.json,
        );
        break;
      }
      const map: Record<string, [string, string]> = {
        postcode: ["/au-check/postcode", "postcode"],
        suburb: ["/au-check/suburb", "q"],
        activity: ["/au-check/activity", "q"],
        "company-name": ["/au-check/company-name", "name"],
        "business-name": ["/au-check/business-name", "name"],
        sanctions: ["/au-check/sanctions", "name"],
        "director-id": ["/au-check/director-id", "id"],
        tfn: ["/au-check/tfn", "tfn"],
        email: ["/au-check/email", "email"],
      };
      const spec = map[sub];
      if (!spec) {
        throw new Error(
          "Usage: milypay check <catalogue|postcode|reverse|suburb|activity|company-name|business-name|sanctions|director-id|tfn|email>",
        );
      }
      if (arg == null) throw new Error(`Usage: milypay check ${sub} <value>`);
      const [path, param] = spec;
      print(await getJson(`${path}?${param}=${encodeURIComponent(String(arg))}`, clientOpts(args)), args.json);
      break;
    }

    case "plates":
    case "plate": {
      const { combination, state, vehicleType } = splitPlateArgs(args._.slice(1));
      if (!combination) {
        process.stdout.write(
          "Usage: milypay plates <combination> [--state VIC|WA|ALL] [--vehicle car|motorcycle|trailer]\n",
        );
        break;
      }
      print(await getJson(platesPath(combination, state, vehicleType), clientOpts(args)), args.json);
      break;
    }

        default:
      throw new Error(`Unknown command: ${cmd}\n\n${usage()}`);
  }
}

main().catch((e) => {
  process.stderr.write(`Error: ${(e as Error).message}\n`);
  process.exit(1);
});
