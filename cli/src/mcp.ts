/**
 * Milypay MCP server (stdio).
 * Exposes Australian data tools for Claude / Cursor / any MCP client.
 *
 * Run: npx milypay mcp
 * Env: MILYPAY_HOST=demo|api|auto (default auto)
 *      MILYPAY_PRIVATE_KEY / SOLANA_PAYER_SECRET for paid API
 *      MILYPAY_EVM_PRIVATE_KEY for paid API on Base (eip155:8453); MILYPAY_NETWORK=base|solana,
 *      MILYPAY_ASSET=USDC|AUDM
 *      MILYPAY_RAIL=ring  pay every call privately via Helius Rings (beta)
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getJson, postJson, type ClientOptions, type HostMode } from "./client.js";
import { DOCS, SERVICES } from "./services.js";
import { loadWallet } from "./wallet.js";
import { choosePayNetwork, loadEvmWallet } from "./evm.js";
import { formatCliError } from "./errors.js";

import { VERSION } from "./version.js";
import { ringBalance, ringShield, ringStatus, ringUnshield } from "./ring.js";

function hostFromEnv(): HostMode {
  const h = (process.env.MILYPAY_HOST || "auto").toLowerCase();
  if (h === "demo" || h === "api" || h === "auto") return h;
  return "auto";
}

function opts(): ClientOptions {
  return {
    host: hostFromEnv(),
    baseUrl: process.env.MILYPAY_BASE_URL,
    rpcUrl: process.env.SOLANA_RPC_URL || process.env.HELIUS_RPC_URL,
    quiet: true,
    rail: process.env.MILYPAY_RAIL === "ring" ? "ring" : undefined,
    ringAsset: process.env.MILYPAY_RING_ASSET,
  };
}

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/** Max characters returned in one tool result; larger payloads are truncated with a note. */
const MAX_TEXT = Number(process.env.MILYPAY_MCP_MAX_CHARS || 200_000);

function ok(data: unknown) {
  // Compact JSON (no pretty-print) keeps big responses small for MCP clients.
  let text = typeof data === "string" ? data : JSON.stringify(data);
  if (text.length > MAX_TEXT) {
    text =
      text.slice(0, MAX_TEXT) +
      `\n…[truncated ${text.length - MAX_TEXT} chars; narrow the query (e.g. key=, maxSeries, limit)]`;
  }
  return { content: [{ type: "text" as const, text }] };
}

function fail(err: unknown) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: formatCliError(err) }],
  };
}

async function runJson(path: string) {
  try {
    return ok(await getJson(path, opts()));
  } catch (e) {
    return fail(e);
  }
}


/** Public tool plus hidden aliases. Aliases stay callable; `enabled: false` hides them from tools/list when the SDK supports it. */
function registerToolWithAliases<Schema extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  aliases: string[],
  config: { title?: string; description: string; inputSchema: Schema },
  handler: (args: { [K in keyof Schema]: z.infer<Schema[K]> }) => unknown,
) {
  const cfg = config as Parameters<McpServer["registerTool"]>[1];
  const fn = handler as Parameters<McpServer["registerTool"]>[2];
  server.registerTool(name, cfg, fn);
  const tools = (server as unknown as { _registeredTools?: Record<string, { enabled?: boolean }> })
    ._registeredTools;
  for (const alias of aliases) {
    server.registerTool(alias, cfg, fn);
    if (tools?.[alias]) tools[alias].enabled = false;
  }
}

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: "milypay",
    version: VERSION,
  });

  server.registerTool(
    "list_services",
    {
      title: "List Milypay services",
      description:
        "List Australian data endpoints available on Milypay with AUD prices. Docs: " + DOCS,
      inputSchema: {},
    },
    async () =>
      ok({
        docs: DOCS,
        host: hostFromEnv(),
        services: SERVICES.map((s) => ({
          id: s.id,
          path: s.path,
          priceAUD: s.price,
          description: s.description,
        })),
      }),
  );

  server.registerTool(
    "whoami",
    {
      title: "Wallet / host status",
      description: "Show configured Solana and Base wallets (if any), payment network and host mode.",
      inputSchema: {},
    },
    async () => {
      const w = loadWallet();
      const e = loadEvmWallet();
      return ok({
        host: hostFromEnv(),
        wallet: w ? { address: w.address, source: w.source } : null,
        baseWallet: e ? { address: e.address, source: e.source, network: "eip155:8453" } : null,
        payNetwork: choosePayNetwork(Boolean(w), Boolean(e)),
        hint: w || e
          ? "Wallet set — auto mode uses paid api.milypay.xyz"
          : "No wallet — auto mode uses free demo host milypay.xyz",
      });
    },
  );

  server.registerTool(
    "lookup_abn",
    {
      title: "Lookup ABN",
      description:
        "Australian Business Register lookup by 11-digit ABN. Returns entity name, status, type, ACN, GST, location.",
      inputSchema: {
        abn: z.string().describe("11-digit Australian Business Number"),
      },
    },
    async ({ abn }) => {
      const a = digits(abn);
      if (a.length !== 11) return fail("ABN must be 11 digits");
      return runJson(`/au-business/abn/${a}`);
    },
  );

  server.registerTool(
    "lookup_acn",
    {
      title: "Lookup business by ACN",
      description: "ABR business identity resolved from a 9-digit ACN.",
      inputSchema: {
        acn: z.string().describe("9-digit Australian Company Number"),
      },
    },
    async ({ acn }) => {
      const a = digits(acn);
      if (a.length !== 9) return fail("ACN must be 9 digits");
      return runJson(`/au-business/acn/${a}`);
    },
  );

  server.registerTool(
    "search_business",
    {
      title: "Search businesses by name",
      description: "ABN name search by business or entity name (ABR).",
      inputSchema: {
        name: z.string().describe("Business or entity name to search"),
        maxResults: z.number().int().min(1).max(50).optional(),
      },
    },
    async ({ name, maxResults }) => {
      const q = new URLSearchParams({ name });
      if (maxResults) q.set("maxResults", String(maxResults));
      return runJson(`/au-business/search?${q}`);
    },
  );

  server.registerTool(
    "lookup_company",
    {
      title: "Lookup Australian company by ACN",
      description:
        "Australian company record by ACN: status, deregistration date, type, class, former names, business names held, change history.",
      inputSchema: {
        acn: z.string().describe("9-digit ACN"),
      },
    },
    async ({ acn }) => {
      const a = digits(acn);
      if (a.length !== 9) return fail("ACN must be 9 digits");
      return runJson(`/au-company/acn/${a}`);
    },
  );

  server.registerTool(
    "search_company",
    {
      title: "Search Australian companies",
      description: "Company name search across current and former names. status filters registered or deregistered.",
      inputSchema: {
        name: z.string().describe("Company name"),
        status: z.enum(["all", "registered", "deregistered"]).optional(),
        limit: z.number().int().min(1).max(25).optional(),
      },
    },
    async ({ name, status, limit }) => {
      const q = new URLSearchParams({ name });
      if (status) q.set("status", status);
      if (limit) q.set("limit", String(limit));
      return runJson(`/au-company/search?${q}`);
    },
  );

  server.registerTool(
    "lookup_company_abn",
    {
      title: "Lookup Australian company by ABN",
      description:
        "Australian company record by ABN: status, deregistration date, former names, business names held, change history.",
      inputSchema: { abn: z.string().describe("11-digit ABN") },
    },
    async ({ abn }) => {
      const a = digits(abn);
      if (a.length !== 11) return fail("ABN must be 11 digits");
      return runJson(`/au-company/abn/${a}`);
    },
  );

  server.registerTool(
    "search_deregistered_companies",
    {
      title: "Search deregistered Australian companies",
      description: "Deregistered companies by name, with deregistration dates (roughly the last 12 months).",
      inputSchema: {
        q: z.string().min(2).describe("Company name"),
        limit: z.number().int().min(1).max(25).optional(),
      },
    },
    async ({ q, limit }) => {
      const qs = new URLSearchParams({ q });
      if (limit) qs.set("limit", String(limit));
      return runJson(`/au-company/deregistered?${qs}`);
    },
  );

  server.registerTool(
    "search_business_names",
    {
      title: "Search Australian business names",
      description:
        "Business-name search: status, registration and cancellation dates, previous state, holder ABN.",
      inputSchema: {
        q: z.string().min(2).describe("Business name"),
        status: z.enum(["all", "registered", "cancelled"]).optional(),
        limit: z.number().int().min(1).max(25).optional(),
      },
    },
    async ({ q, status, limit }) => {
      const qs = new URLSearchParams({ q });
      if (status) qs.set("status", status);
      if (limit) qs.set("limit", String(limit));
      return runJson(`/au-company/business-names/search?${qs}`);
    },
  );

  server.registerTool(
    "business_names_by_abn",
    {
      title: "Business names held by an ABN",
      description: "Every business name registered to an ABN, with status and dates.",
      inputSchema: { abn: z.string().describe("11-digit ABN") },
    },
    async ({ abn }) => {
      const a = digits(abn);
      if (a.length !== 11) return fail("ABN must be 11 digits");
      return runJson(`/au-business-names/${a}`);
    },
  );

  server.registerTool(
    "company_report",
    {
      title: "Official Australian company extract",
      description:
        "Paid official Australian company extract (directors, office, share capital). ~$12 AUD on paid API. Demo host may return sandbox.",
      inputSchema: {
        acn: z.string().describe("9-digit ACN"),
      },
      annotations: { openWorldHint: true },
    },
    async ({ acn }) => {
      const a = digits(acn);
      if (a.length !== 9) return fail("ACN must be 9 digits");
      return runJson(`/au-company-report?acn=${a}`);
    },
  );

  server.registerTool(
    "address_validate",
    {
      title: "Validate Australian address",
      description: "Validate address against G-NAF. Returns canonical form, GNAF PID, geocode.",
      inputSchema: {
        q: z.string().describe("Address query, e.g. '1 bligh st sydney'"),
      },
    },
    async ({ q }) => runJson(`/au-address/validate?${new URLSearchParams({ q })}`),
  );

  server.registerTool(
    "address_search",
    {
      title: "Search / autocomplete address",
      description: "Ranked Australian address matches from G-NAF.",
      inputSchema: {
        q: z.string().describe("Partial address"),
        limit: z.number().int().min(1).max(20).optional(),
      },
    },
    async ({ q, limit }) => {
      const qs = new URLSearchParams({ q });
      if (limit) qs.set("limit", String(limit));
      return runJson(`/au-address/search?${qs}`);
    },
  );

  server.registerTool(
    "address_geocode",
    {
      title: "Geocode Australian address",
      description: "Latitude/longitude for an Australian address (G-NAF).",
      inputSchema: {
        q: z.string().describe("Address to geocode"),
      },
    },
    async ({ q }) => runJson(`/au-address/geocode?${new URLSearchParams({ q })}`),
  );

  server.registerTool(
    "lookup_super",
    {
      title: "Lookup super fund",
      description: "Australian super fund lookup by ABN: fund name, status, type, USIs.",
      inputSchema: {
        abn: z.string().describe("11-digit fund ABN"),
      },
    },
    async ({ abn }) => {
      const a = digits(abn);
      if (a.length !== 11) return fail("ABN must be 11 digits");
      return runJson(`/au-super/abn/${a}`);
    },
  );

  server.registerTool(
    "weather",
    {
      title: "Australian weather",
      description:
        "Current conditions + multi-day forecast. Pass address q= or lat+lng. BOM ACCESS-G via Open-Meteo.",
      inputSchema: {
        q: z.string().optional().describe("Australian address"),
        lat: z.number().optional(),
        lng: z.number().optional(),
        days: z.number().int().min(1).max(14).optional(),
      },
    },
    async ({ q, lat, lng, days }) => {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (lat != null) qs.set("lat", String(lat));
      if (lng != null) qs.set("lng", String(lng));
      if (days != null) qs.set("days", String(days));
      if (!qs.has("q") && !(qs.has("lat") && qs.has("lng"))) {
        return fail("Provide q (address) or lat+lng");
      }
      return runJson(`/au-weather?${qs}`);
    },
  );

  server.registerTool(
    "lookup_bsb",
    {
      title: "Lookup BSB",
      description:
        "AusPayNet BSB directory: bank, branch, address, payment methods. Accept 012-002 or 012002.",
      inputSchema: {
        bsb: z.string().describe("BSB with or without hyphen"),
      },
    },
    async ({ bsb }) => {
      const d = digits(bsb);
      if (d.length !== 6) return fail("BSB must be 6 digits");
      const formatted = `${d.slice(0, 3)}-${d.slice(3)}`;
      return runJson(`/au-bsb/${encodeURIComponent(formatted)}`);
    },
  );

  server.registerTool(
    "search_bsb",
    {
      title: "Search BSBs",
      description: "Search BSBs by bank name, branch, or suburb.",
      inputSchema: {
        q: z.string().describe("Search query"),
        limit: z.number().int().min(1).max(20).optional(),
      },
    },
    async ({ q, limit }) => {
      const qs = new URLSearchParams({ q });
      if (limit) qs.set("limit", String(limit));
      return runJson(`/au-bsb/search?${qs}`);
    },
  );

  server.registerTool(
    "postage",
    {
      title: "Postage rates",
      description:
        "Domestic parcel rates (--from/--to/--weight + dimensions) or international (--country/--weight).",
      inputSchema: {
        from: z.string().optional().describe("From postcode (domestic)"),
        to: z.string().optional().describe("To postcode (domestic)"),
        country: z.string().optional().describe("ISO country code (international)"),
        weight: z.number().positive().describe("Weight in kg"),
        length: z.number().positive().optional().describe("cm (domestic)"),
        width: z.number().positive().optional().describe("cm (domestic)"),
        height: z.number().positive().optional().describe("cm (domestic)"),
      },
    },
    async (args) => {
      const qs = new URLSearchParams();
      qs.set("weight", String(args.weight));
      if (args.country) qs.set("country", args.country);
      if (args.from) qs.set("from", args.from);
      if (args.to) qs.set("to", args.to);
      if (args.length != null) qs.set("length", String(args.length));
      if (args.width != null) qs.set("width", String(args.width));
      if (args.height != null) qs.set("height", String(args.height));
      if (!args.country && !(args.from && args.to)) {
        return fail("Need from+to (domestic) or country (international)");
      }
      return runJson(`/au-postage?${qs}`);
    },
  );

  server.registerTool(
    "call",
    {
      title: "Raw API call",
      description:
        "GET an arbitrary Milypay path, e.g. /au-business/abn/55695484756. Prefer typed tools when possible.",
      inputSchema: {
        path: z
          .string()
          .describe("API path starting with /, e.g. /au-bsb/012-002"),
      },
    },
    async ({ path }) => {
      const p = path.startsWith("/") ? path : `/${path}`;
      return runJson(p);
    },
  );

  // Resource: agents guide
  server.registerResource(
    "agents-guide",
    "milypay://agents.md",
    {
      title: "Milypay agents guide",
      description: "Agent-facing documentation URL and service summary",
      mimeType: "text/markdown",
    },
    async () => ({
      contents: [
        {
          uri: "milypay://agents.md",
          mimeType: "text/markdown",
          text: [
            `# Milypay MCP`,
            ``,
            `Full guide: ${DOCS}`,
            `Host mode: ${hostFromEnv()} (env MILYPAY_HOST)`,
            ``,
            `## Services`,
            ...SERVICES.map((s) => `- ${s.id} — ${s.path} — $${s.price} AUD — ${s.description}`),
          ].join("\n"),
        },
      ],
    }),
  );


  server.registerTool(
    "abs_dataflows",
    {
      description: "Search or list ABS (Australian Bureau of Statistics) SDMX dataflows — CPI, wages, population, census, retail, etc.",
      inputSchema: {
        q: z.string().optional().describe("Search query e.g. CPI, wage, population"),
        limit: z.number().int().min(1).max(200).optional(),
      },
    },
    async ({ q, limit }) => {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (limit) qs.set("limit", String(limit));
      const path = `/au-abs/dataflows${qs.toString() ? `?${qs}` : ""}`;
      return runJson(path);
    },
  );

  server.registerTool(
    "abs_dataflow",
    {
      description: "ABS dataflow structure/metadata by id (e.g. CPI, WPI, RT).",
      inputSchema: { id: z.string().describe("Dataflow id e.g. CPI") },
    },
    async ({ id }) => runJson(`/au-abs/dataflow/${encodeURIComponent(id)}`),
  );

  server.registerTool(
    "abs_data",
    {
      description: "Fetch ABS statistical series (normalised observations). Prefer a series key + startPeriod.",
      inputSchema: {
        dataflow: z.string().describe("e.g. CPI"),
        key: z.string().optional().describe("SDMX key e.g. 1.10001.10.50.Q"),
        startPeriod: z.string().optional().describe("e.g. 2020 or 2020-Q1"),
        endPeriod: z.string().optional(),
        maxSeries: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("Max series returned (default 10). Use a specific key for one series."),
      },
    },
    async ({ dataflow, key, startPeriod, endPeriod, maxSeries }) => {
      const qs = new URLSearchParams();
      qs.set("maxSeries", String(maxSeries ?? 10));
      if (key) qs.set("key", key);
      if (startPeriod) qs.set("startPeriod", startPeriod);
      if (endPeriod) qs.set("endPeriod", endPeriod);
      if (!key && !startPeriod) qs.set("startPeriod", "2020");
      const q = qs.toString();
      return runJson(`/au-abs/data/${encodeURIComponent(dataflow)}${q ? `?${q}` : ""}`);
    },
  );

  server.registerTool(
    "abs_cpi",
    {
      description: "Headline Australian CPI (All groups, quarterly index) with latest value, QoQ and YoY % change. ABS cat. 6401.0.",
      inputSchema: {
        startPeriod: z.string().optional().describe("e.g. 2015"),
      },
    },
    async ({ startPeriod }) => {
      const qs = startPeriod ? `?startPeriod=${encodeURIComponent(startPeriod)}` : "";
      return runJson(`/au-abs/cpi${qs}`);
    },
  );



  server.registerTool(
    "transit_regions",
    {
      description: "List Australian public transport regions available on Milypay (live GTFS-RT + planned).",
      inputSchema: {},
    },
    async () => runJson("/au-transit/regions"),
  );

  server.registerTool(
    "transit_vehicles",
    {
      description: "Live public transport vehicle positions (GTFS-RT). region=seq (QLD Translink) or sa (Adelaide).",
      inputSchema: {
        region: z.string().describe("seq or sa"),
        routeId: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      },
    },
    async ({ region, routeId, limit }) => {
      const qs = new URLSearchParams();
      if (routeId) qs.set("routeId", routeId);
      if (limit) qs.set("limit", String(limit));
      const q = qs.toString();
      return runJson(`/au-transit/${encodeURIComponent(region)}/vehicles${q ? `?${q}` : ""}`);
    },
  );

  server.registerTool(
    "transit_trip_updates",
    {
      description: "Live trip delays and stop ETAs (GTFS-RT).",
      inputSchema: {
        region: z.string().describe("seq or sa"),
        routeId: z.string().optional(),
        stopId: z.string().optional(),
        limit: z.number().int().min(1).max(150).optional(),
      },
    },
    async ({ region, routeId, stopId, limit }) => {
      const qs = new URLSearchParams();
      if (routeId) qs.set("routeId", routeId);
      if (stopId) qs.set("stopId", stopId);
      if (limit) qs.set("limit", String(limit));
      const q = qs.toString();
      return runJson(`/au-transit/${encodeURIComponent(region)}/trip-updates${q ? `?${q}` : ""}`);
    },
  );

  server.registerTool(
    "transit_alerts",
    {
      description: "Public transport service alerts (GTFS-RT).",
      inputSchema: {
        region: z.string().describe("seq or sa"),
        routeId: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    },
    async ({ region, routeId, limit }) => {
      const qs = new URLSearchParams();
      if (routeId) qs.set("routeId", routeId);
      if (limit) qs.set("limit", String(limit));
      const q = qs.toString();
      return runJson(`/au-transit/${encodeURIComponent(region)}/alerts${q ? `?${q}` : ""}`);
    },
  );

  server.registerTool(
    "transit_summary",
    {
      description: "Summary counts of vehicles, trip updates, and alerts for a transit region.",
      inputSchema: { region: z.string().describe("seq or sa") },
    },
    async ({ region }) => runJson(`/au-transit/${encodeURIComponent(region)}/summary`),
  );



  server.registerTool(
    "plates_check",
    {
      description:
        "Check if an Australian personalised/custom number plate combination is available from the state's official checker. state=VIC (VPlates) or WA (Department of Transport) are live; ALL checks every state ($0.05, others reported unsupported). Invalid input or unsupported states are rejected before payment; upstream failures are not charged. Indicative only, subject to state approval.",
      inputSchema: {
        combination: z.string().min(1).max(9).describe("Plate characters, e.g. ONESOL (spaces/dots ignored)"),
        state: z.string().optional().describe("VIC (default), WA, or ALL. NSW/QLD/SA/TAS/ACT/NT are not automated yet."),
        vehicleType: z.enum(["car", "motorcycle", "trailer"]).optional(),
      },
    },
    async ({ combination, state, vehicleType }) => {
      const qs = new URLSearchParams({ combination, state: (state || "VIC").toUpperCase() });
      if (vehicleType) qs.set("vehicleType", vehicleType);
      return runJson(`/au-plates/check?${qs}`);
    },
  );


  server.registerTool(
    "au_ppsr_sample",
    {
      title: "Security-interest search examples",
      description:
        "Free example responses (sample: true, fictional data) showing the response shape of Australian personal property security-interest and vehicle encumbrance searches.",
      inputSchema: {},
    },
    async () => runJson("/au-ppsr/sample"),
  );

  server.registerTool(
    "au_ppsr_organisation_search",
    {
      title: "Organisation security-interest search",
      description:
        "Security interests registered against an Australian organisation, by ACN, ABN, ARBN or ARSN. Individual grantor searches are not offered. Use au_ppsr_sample for the free response shape.",
      inputSchema: {
        idType: z.enum(["acn", "abn", "arbn", "arsn"]).describe("Organisation number type"),
        number: z.string().describe("Organisation number, e.g. 004028077 (ACN) or 49004028077 (ABN)"),
      },
    },
    async ({ idType, number }) => {
      const qs = new URLSearchParams({ [idType]: digits(number) });
      return runJson(`/au-ppsr/organisation?${qs}`);
    },
  );

  server.registerTool(
    "au_ppsr_serial_search",
    {
      title: "Vehicle / serial-number encumbrance search",
      description:
        "Security interests over a vehicle (17-character VIN or chassis number), boat (HIN) or aircraft (serial), with vehicle details where available. Use au_ppsr_sample for the free response shape.",
      inputSchema: {
        vin: z.string().optional().describe("17-character VIN"),
        serial: z.string().optional().describe("Chassis number, boat HIN or aircraft serial (when vin is not given)"),
        type: z.enum(["chassis", "hin", "aircraft"]).optional().describe("Required with serial"),
      },
    },
    async ({ vin, serial, type }) => {
      const qs = new URLSearchParams();
      if (vin) qs.set("vin", vin.trim());
      if (serial) qs.set("serial", serial.trim());
      if (type) qs.set("type", type);
      if (!qs.has("vin") && !qs.has("serial")) return fail("Provide vin or serial + type");
      return runJson(`/au-ppsr/serial?${qs}`);
    },
  );

  server.registerTool(
    "au_ppsr_registration_lookup",
    {
      title: "Security-interest registration lookup",
      description:
        "Look up one security-interest registration by its 15-digit registration number. Use au_ppsr_sample for the free response shape.",
      inputSchema: {
        number: z.string().describe("15-digit registration number"),
      },
    },
    async ({ number }) => {
      const n = digits(number);
      if (n.length !== 15) return fail("Registration number must be 15 digits");
      return runJson(`/au-ppsr/registration?number=${encodeURIComponent(n)}`);
    },
  );

  server.registerTool(
    "energy_nem",
    {
      description: "Live Australian NEM wholesale electricity price and demand for all regions (AEMO). Returns $/MWh spot, demand MW, generation, interconnectors.",
      inputSchema: {},
    },
    async () => runJson("/au-energy/nem"),
  );

  server.registerTool(
    "energy_nem_region",
    {
      description: "Live NEM snapshot for one region. region=NSW1|QLD1|SA1|TAS1|VIC1 (or NSW/QLD/SA/TAS/VIC).",
      inputSchema: { region: z.string().describe("NSW1, VIC1, QLD1, SA1, TAS1") },
    },
    async ({ region }) => runJson(`/au-energy/nem/${encodeURIComponent(region)}`),
  );

  server.registerTool(
    "energy_notices",
    {
      description: "Recent AEMO National Electricity Market notices (non-conformance, outages, etc).",
      inputSchema: { limit: z.number().int().min(1).max(50).optional() },
    },
    async ({ limit }) => {
      const q = limit ? `?limit=${limit}` : "";
      return runJson(`/au-energy/notices${q}`);
    },
  );



  server.registerTool(
      "lookup_phone",
      {
        description: "Phone line intelligence: valid, country, line type (mobile/landline/voip), carrier. NOT personal identity or caller name. Accepts E.164 (+61…) or AU 04…",
        inputSchema: {
          number: z.string().describe("E.164 phone e.g. +614****5678 or AU mobile 0412345678"),
        },
      },
      async ({ number }) => runJson(`/au-phone?number=${encodeURIComponent(number)}`),
    );

    server.registerTool(
      "domains_check",
    {
      description: "Check DNS domain availability (x402 catalogue).",
      inputSchema: { name: z.string() },
    },
    async ({ name }: { name: string }) => runJson(`/domains/check?name=${encodeURIComponent(name)}`),
  );

  server.registerTool(
    "domains_quote",
    {
      description: "Quote domain registration chargeUsd for x402.",
      inputSchema: { name: z.string(), years: z.number().optional() },
    },
    async ({ name, years }: { name: string; years?: number }) =>
      runJson(`/domains/quote?name=${encodeURIComponent(name)}&years=${years || 1}`),
  );

  server.registerTool(
    "rides_quote",
      {
        description:
          "Ride-hail price estimates only (no booking). start/end lat/lng. Returns product prices and surge.",
        inputSchema: {
          start_lat: z.number(),
          start_lng: z.number(),
          end_lat: z.number(),
          end_lng: z.number(),
          seat_count: z.number().int().min(1).max(10).optional(),
        },
      },
      async ({ start_lat, start_lng, end_lat, end_lng, seat_count }) => {
        const qs = new URLSearchParams({
          start_lat: String(start_lat),
          start_lng: String(start_lng),
          end_lat: String(end_lat),
          end_lng: String(end_lng),
        });
        if (seat_count) qs.set("seat_count", String(seat_count));
        return runJson(`/au-rides/quote?${qs}`);
      },
    );

    server.registerTool(
      "rides_eta",
      {
        description: "Ride-hail pickup ETA estimates only (no booking).",
        inputSchema: {
          start_lat: z.number(),
          start_lng: z.number(),
          product_id: z.string().optional(),
        },
      },
      async ({ start_lat, start_lng, product_id }) => {
        const qs = new URLSearchParams({
          start_lat: String(start_lat),
          start_lng: String(start_lng),
        });
        if (product_id) qs.set("product_id", product_id);
        return runJson(`/au-rides/eta?${qs}`);
      },
    );

    server.registerTool(
      "rides_products",
      {
        description: "Ride-hail products available at a lat/lng (no booking).",
        inputSchema: { lat: z.number(), lng: z.number() },
      },
      async ({ lat, lng }) =>
        runJson(`/au-rides/products?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`),
    );

  server.registerTool(
    "check_postcode",
    {
      description: "Suburbs in an AU/NZ postcode.",
      inputSchema: { postcode: z.string(), country: z.string().optional() },
    },
    async ({ postcode, country }) => {
      const qs = new URLSearchParams({ postcode });
      if (country) qs.set("country", country);
      return runJson(`/au-check/postcode?${qs}`);
    },
  );

  server.registerTool(
    "check_company_name",
    {
      description: "Company name availability.",
      inputSchema: { name: z.string() },
    },
    async ({ name }) => runJson(`/au-check/company-name?name=${encodeURIComponent(name)}`),
  );

  server.registerTool(
    "check_sanctions",
    {
      description: "Sanctions screening against 11 lists. Optional birth_year, country, city.",
      inputSchema: {
        name: z.string(),
        birth_year: z.string().optional(),
        country: z.string().optional(),
        city: z.string().optional(),
      },
    },
    async ({ name, birth_year, country, city }) => {
      const qs = new URLSearchParams({ name });
      if (birth_year) qs.set("birth_year", birth_year);
      if (country) qs.set("country", country);
      if (city) qs.set("city", city);
      return runJson(`/au-check/sanctions?${qs}`);
    },
  );

  server.registerTool(
    "check_email",
    {
      description: "Email format/MX/deliverability.",
      inputSchema: { email: z.string() },
    },
    async ({ email }) => runJson(`/au-check/email?email=${encodeURIComponent(email)}`),
  );

  // --- Verification checks (all /au-check routes) ---
  server.registerTool(
    "check_catalogue",
    { description: "Verification-checks catalogue (postcode, reverse geo, names, sanctions, checksums).", inputSchema: {} },
    async () => runJson(`/au-check`),
  );
  server.registerTool(
    "check_reverse",
    {
      description: "Reverse geocode a lat/lng to the nearest Australian address.",
      inputSchema: { lat: z.number(), lng: z.number() },
    },
    async ({ lat, lng }) =>
      runJson(`/au-check/reverse?${new URLSearchParams({ lat: String(lat), lng: String(lng) })}`),
  );
  server.registerTool(
    "check_suburb",
    { description: "Suburb / locality autocomplete.", inputSchema: { q: z.string() } },
    async ({ q }) => runJson(`/au-check/suburb?${new URLSearchParams({ q })}`),
  );
  server.registerTool(
    "check_activity",
    { description: "ANZSIC / business activity search.", inputSchema: { q: z.string() } },
    async ({ q }) => runJson(`/au-check/activity?${new URLSearchParams({ q })}`),
  );
  server.registerTool(
    "check_business_name",
    { description: "Business name availability.", inputSchema: { name: z.string() } },
    async ({ name }) => runJson(`/au-check/business-name?${new URLSearchParams({ name })}`),
  );
  server.registerTool(
    "check_director_id",
    {
      description: "Director ID checksum (15 digits). Structural validity only, not a live registry lookup.",
      inputSchema: { id: z.string() },
    },
    async ({ id }) => runJson(`/au-check/director-id?${new URLSearchParams({ id })}`),
  );
  server.registerTool(
    "check_tfn",
    {
      description: "TFN checksum. Structural validity only, not a live registry lookup.",
      inputSchema: { tfn: z.string() },
    },
    async ({ tfn }) => runJson(`/au-check/tfn?${new URLSearchParams({ tfn })}`),
  );

  // --- Company extracts (test mode) ---
  registerToolWithAliases(
    server,
    "company_extract_catalogue",
    ["asic_extract_catalogue"],
    { description: "Company extract catalogue and prices (test mode).", inputSchema: {} },
    async () => runJson(`/au-company-extract`),
  );
  registerToolWithAliases(
    server,
    "company_extract_search",
    ["asic_extract_search"],
    {
      description: "Organisation name search (test mode). Returns NNIs for details/purchase.",
      inputSchema: { name: z.string().describe("Organisation name, e.g. milysec") },
    },
    async ({ name }) => runJson(`/au-company-extract/search?${new URLSearchParams({ name })}`),
  );
  registerToolWithAliases(
    server,
    "company_extract_company",
    ["asic_extract_company"],
    {
      description: "Company details + canPurchase flags by NNI (ACN for companies).",
      inputSchema: { nni: z.string().describe("NNI / ACN, e.g. 695484756") },
    },
    async ({ nni }) => runJson(`/au-company-extract/company/${digits(nni)}`),
  );
  registerToolWithAliases(
    server,
    "company_extract_business",
    ["asic_extract_business"],
    {
      description: "Business name details by NNI.",
      inputSchema: { nni: z.string() },
    },
    async ({ nni }) => runJson(`/au-company-extract/business/${digits(nni)}`),
  );
  registerToolWithAliases(
    server,
    "company_extract_purchase",
    ["asic_extract_purchase"],
    {
      description:
        "Buy a company extract (POST, always paid via x402: 0.10 current / 0.20 historical in test mode). Returns extractId + buyer token. Needs a wallet (MILYPAY_PRIVATE_KEY).",
      inputSchema: {
        nni: z.string(),
        kind: z.enum(["company", "business"]).optional(),
        type: z.enum(["current", "historical"]).optional(),
      },
    },
    async ({ nni, kind, type }) => {
      try {
        return ok(
          await postJson(
            `/au-company-extract/purchase`,
            { nni: digits(nni), kind: kind || "company", type: type || "current" },
            opts(),
          ),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
  registerToolWithAliases(
    server,
    "company_extract_status",
    ["asic_extract_status"],
    {
      description: "Extract status by extractId (buyer token from the purchase response required).",
      inputSchema: { id: z.string(), token: z.string() },
    },
    async ({ id, token }) => runJson(`/au-company-extract/status/${digits(id)}?${new URLSearchParams({ token })}`),
  );
  registerToolWithAliases(
    server,
    "company_extract_download",
    ["asic_extract_download"],
    {
      description: "Download a purchased extract as JSON (pdf=true adds pdfBase64). Buyer token required.",
      inputSchema: { id: z.string(), token: z.string(), pdf: z.boolean().optional() },
    },
    async ({ id, token, pdf }) => {
      const qs = new URLSearchParams({ token });
      if (pdf) qs.set("pdf", "1");
      return runJson(`/au-company-extract/extract/${digits(id)}?${qs}`);
    },
  );

  // --- Catalogues / health ---
  server.registerTool(
    "energy_catalogue",
    { description: "Australian energy products catalogue.", inputSchema: {} },
    async () => runJson(`/au-energy`),
  );
  server.registerTool(
    "rides_catalogue",
    { description: "Rides catalogue (quote-only, no booking).", inputSchema: {} },
    async () => runJson(`/au-rides`),
  );
  server.registerTool(
    "domains_catalogue",
    { description: "Domain catalogue (x402 register proxy).", inputSchema: {} },
    async () => runJson(`/domains`),
  );
  server.registerTool(
    "service_status",
    { description: "Milypay service health, including degraded upstreams.", inputSchema: {} },
    async () => runJson(`/status`),
  );

  server.registerTool(
    "moneygram_status",
    {
      description:
        "Wallet funding status for a pre-x402 top-up. Funding does NOT settle x402 — it adds USDC so you can pay. Demo UI: https://milypay.xyz/fund",
      inputSchema: {},
    },
    async () => runJson(`/ramp/moneygram`),
  );

  server.registerTool(
    "moneygram_session",
    {
      description:
        "Create a sandbox wallet-funding session. Returns widgetUrl + sessionToken. Open the widget to add USDC to a Solana wallet, then retry paid x402 calls. mode=on-ramp (fund) or off-ramp (cash out).",
      inputSchema: {
        mode: z
          .enum(["on-ramp", "off-ramp"])
          .optional()
          .describe("on-ramp (default) funds wallet; off-ramp cashes out"),
      },
    },
    async ({ mode }) => {
      try {
        return ok(
          await postJson(
            `/ramp/moneygram/session`,
            { mode: mode || "on-ramp" },
            opts(),
          ),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  // --- Helius Rings private payments (beta; confidential, not anonymous) ---
  const RING_NOTE =
    " Private payments (beta): amount and asset hidden on-chain; sender and recipient public. Needs Node >= 22.12 and @milypay/ring.";
  const ringAsset = z.enum(["USDC", "AUDD"]).optional().describe("USDC (default) or AUDD");
  const wrap = async (fn: () => Promise<unknown>) => {
    try {
      return ok(await fn());
    } catch (e) {
      return fail(e);
    }
  };

  server.registerTool(
    "ring_status",
    { description: "Your private-payment identity: Solana address, shielded address, sponsored endpoints." + RING_NOTE, inputSchema: {} },
    async () => wrap(() => ringStatus()),
  );

  server.registerTool(
    "ring_balance",
    { description: "Private ring balances (USDC, AUDD) and public SOL for fees." + RING_NOTE, inputSchema: { asset: ringAsset } },
    async ({ asset }) => wrap(() => ringBalance(asset)),
  );

  server.registerTool(
    "ring_shield",
    {
      description:
        "Move public USDC/AUDD into your private ring balance. Simulates unless confirm=true (a real shield spends funds)." + RING_NOTE,
      inputSchema: { amount: z.string().describe("Human amount, e.g. 0.10"), asset: ringAsset, confirm: z.boolean().optional() },
    },
    async ({ amount, asset, confirm }) => wrap(() => ringShield(amount, asset || "USDC", confirm !== true)),
  );

  server.registerTool(
    "ring_unshield",
    {
      description: "Move private ring funds back to a public wallet (default: your own). Requires confirm=true." + RING_NOTE,
      inputSchema: { amount: z.string(), asset: ringAsset, to: z.string().optional(), confirm: z.boolean() },
    },
    async ({ amount, asset, to, confirm }) =>
      confirm === true
        ? wrap(() => ringUnshield(amount, asset || "USDC", to))
        : fail(new Error("Set confirm=true to unshield (this sends a transaction).")),
  );

  server.registerTool(
    "ring_pay",
    {
      description:
        "Call any paid Milypay path (e.g. /au-company/acn/695484756) and pay privately from your ring balance (private-exact)." + RING_NOTE,
      inputSchema: { path: z.string().describe("API path starting with /"), asset: ringAsset },
    },
    async ({ path, asset }) =>
      wrap(() => getJson(path.startsWith("/") ? path : `/${path}`, { ...opts(), host: "api", rail: "ring", ringAsset: asset })),
  );

    const transport = new StdioServerTransport();
  await server.connect(transport);
  // Keep process alive — transport owns stdio
}
