#!/usr/bin/env node
/**
 * Milypay Australian Property Due-Diligence AI-Agent Demo
 *
 * Runs a composite property due-diligence check (address validation, ABN lookup,
 * Australian company and business-name data, BSB verification, and sanctions
 * screening) against Milypay's free demo host by default.
 *
 * Zero external dependencies — requires Node 20+ (built-in fetch).
 *
 * Usage:
 *   node examples/proptech-due-diligence-demo.mjs
 *   node examples/proptech-due-diligence-demo.mjs --host http://127.0.0.1:3000
 *   node examples/proptech-due-diligence-demo.mjs --address "101 Collins St Melbourne VIC 3000" --abn 49004028077 --bsb 012002 --entity "BHP Group Limited"
 *   node examples/proptech-due-diligence-demo.mjs --json
 */

const DEFAULTS = {
  address: "1 Bligh St Sydney NSW 2000",
  abn: "49004028077",
  bsb: "012002",
  entity: "BHP Group Limited",
};

function parseArgs(argv) {
  const opts = {
    host: process.env.MILYPAY_HOST || "https://milypay.xyz/api",
    address: DEFAULTS.address,
    abn: DEFAULTS.abn,
    acn: "",
    company: "",
    bsb: DEFAULTS.bsb,
    entity: DEFAULTS.entity,
    jsonOnly: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--json") opts.jsonOnly = true;
    else if (arg === "--host") opts.host = next();
    else if (arg === "--address") opts.address = next();
    else if (arg === "--abn") opts.abn = next();
    else if (arg === "--acn") opts.acn = next();
    else if (arg === "--company") opts.company = next();
    else if (arg === "--bsb") opts.bsb = next();
    else if (arg === "--entity") opts.entity = next();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function buildEndpointUrl(hostInput, params) {
  let base = hostInput.trim().replace(/\/+$/, "");
  if (base === "demo") base = "https://milypay.xyz/api";
  else if (base === "api" || base === "paid") base = "https://api.milypay.xyz";

  let urlPath;
  if (base.endsWith("/au-property/due-diligence")) {
    urlPath = base;
  } else if (base.includes("api.milypay.xyz")) {
    urlPath = `${base}/au-property/due-diligence`;
  } else if (base.endsWith("/api")) {
    urlPath = `${base}/au-property/due-diligence`;
  } else {
    urlPath = `${base}/api/au-property/due-diligence`;
  }

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) qs.set(k, v);
  }
  return `${urlPath}?${qs.toString()}`;
}

function formatStatus(section) {
  if (!section || typeof section !== "object") return "unknown";
  if (section.status === "ok") return "OK";
  if (section.status === "skipped") return `SKIPPED (${section.reason || ""})`;
  if (section.status === "not_found") return `NOT FOUND (${section.error || ""})`;
  return `ERROR [${section.http_status || "?"}] (${section.error || "failed"})`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Milypay Australian Property Due-Diligence Demo

Options:
  --host <url|demo|api>  Base host (default: MILYPAY_HOST or https://milypay.xyz/api)
  --address <str>        Australian street address (default: "${DEFAULTS.address}")
  --abn <str>            11-digit ABN (default: "${DEFAULTS.abn}")
  --acn <str>            9-digit ACN
  --company <str>        Company name to search
  --bsb <str>            6-digit BSB (default: "${DEFAULTS.bsb}")
  --entity <str>         Entity/person name for sanctions screening (default: "${DEFAULTS.entity}")
  --json                 Print raw JSON response only
  -h, --help             Show this help
`);
    return;
  }

  const url = buildEndpointUrl(opts.host, {
    address: opts.address,
    abn: opts.abn,
    acn: opts.acn,
    company: opts.company,
    bsb: opts.bsb,
    entity: opts.entity,
  });

  if (!opts.jsonOnly) {
    console.log(`-> GET ${url}\n`);
  }

  const res = await fetch(url, {
    headers: { accept: "application/json" },
  });

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // non-JSON fallback
  }

  if (opts.jsonOnly) {
    console.log(data ? JSON.stringify(data, null, 2) : text);
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (res.status === 402) {
    console.log("HTTP 402 Payment Required (x402 challenge received).");
    console.log("To settle automatically in AUDD on Solana via x402:");
    console.log("  1. Use the Milypay CLI with your Solana wallet key:");
    console.log("     MILYPAY_PRIVATE_KEY=<base58-key> npx milypay --api services");
    console.log("  2. Or use milypay-sdk / any x402-compatible client against:");
    console.log("     https://api.milypay.xyz/au-property/due-diligence");
    if (data) console.log("\nChallenge body:\n" + JSON.stringify(data, null, 2));
    return;
  }

  if (!res.ok) {
    console.error(`HTTP ${res.status} ${res.statusText}`);
    console.error(data ? JSON.stringify(data, null, 2) : text);
    process.exitCode = 1;
    return;
  }

  console.log("=== Milypay Property Due-Diligence Report ===");
  console.log(`Timestamp : ${data?.timestamp || "n/a"}`);
  console.log(`Checks run: ${Array.isArray(data?.checks_run) ? data.checks_run.join(", ") : "n/a"}`);
  if (data?.summary) {
    const s = data.summary;
    console.log(`Summary   : ${s.ok}/${s.requested} ok, ${s.not_found} not found, ${s.errors} errors, ${s.skipped} skipped`);
  }
  console.log("");
  for (const key of ["address", "abn", "company", "bsb", "sanctions"]) {
    console.log(`  ${key.padEnd(10)}: ${formatStatus(data?.[key])}`);
  }
  if (Array.isArray(data?.coming_soon) && data.coming_soon.length > 0) {
    console.log(`\nComing soon: ${data.coming_soon.join(", ")} (Australian title searches)`);
  }

  console.log("\n=== Full JSON ===");
  console.log(JSON.stringify(data, null, 2));

  console.log("\n--- Paid x402 settlement (AUDD on Solana, A$0.04/call) ---");
  console.log("Paid URL : https://api.milypay.xyz/au-property/due-diligence");
  console.log("MCP tool : au_property_due_diligence (https://milypay.xyz/api/mcp)");
  console.log("CLI/SDK  : https://milypay.xyz/proptech");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
