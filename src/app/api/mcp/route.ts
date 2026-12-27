import { NextResponse } from "next/server";
import { dispatchDemoGet } from "@/lib/mcp-dispatch";
import { MCP_SERVER_VERSION, x402PaymentTerms } from "@/lib/discovery";

/**
 * Hosted Milypay MCP server (Streamable HTTP, stateless) at /api/mcp.
 *
 * Read-only: every tool runs the free demo API handlers in-process, so no
 * wallet or key is needed and nothing is ever paid from this endpoint.
 * Paid production calls use the stdio server (`npx -y milypay mcp`) or raw x402.
 */

export const dynamic = "force-dynamic";

const SERVER_INFO = { name: "milypay", version: MCP_SERVER_VERSION };
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const LATEST_VERSION = SUPPORTED_VERSIONS[0];
const MAX_TEXT = 100_000;

type Args = Record<string, unknown>;
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Demo API path (under /api) for the given arguments. */
  path: (a: Args) => string;
};

const str = (description: string) => ({ type: "string", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

function s(a: Args, k: string): string {
  const v = a[k];
  if (v === undefined || v === null || v === "") throw new Error(`Missing required argument: ${k}`);
  return String(v);
}
function digits(a: Args, k: string): string {
  return s(a, k).replace(/\D/g, "");
}
function q(params: Record<string, unknown>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  }
  const t = u.toString();
  return t ? `?${t}` : "";
}
const enc = encodeURIComponent;

const TOOLS: Tool[] = [
  {
    name: "list_services",
    title: "List Milypay services",
    description:
      "List Milypay endpoints with prices and payment options (x402 manifest). Start here to discover what is available.",
    inputSchema: obj({}),
    path: () => "/.well-known/x402",
  },
  {
    name: "au_property_due_diligence",
    title: "Australian property due diligence",
    description:
      "Composite Australian property due-diligence check combining address validation, ABN lookup, Australian company and business-name data, BSB verification, and sanctions screening in one call. Australian title searches: coming soon.",
    inputSchema: obj({
      address: str("Australian street address to validate"),
      abn: str("11-digit Australian Business Number"),
      acn: str("9-digit Australian Company Number"),
      company: str("Australian company name to search"),
      bsb: str("6-digit Australian BSB (with or without hyphen)"),
      entity: str("Person or entity name for sanctions screening (defaults to company if provided)"),
    }),
    path: (a) =>
      `/api/au-property/due-diligence${q({
        address: a.address,
        abn: a.abn,
        acn: a.acn,
        company: a.company,
        bsb: a.bsb,
        entity: a.entity,
      })}`,
  },
  {
    name: "lookup_abn",
    title: "Look up an ABN",
    description: "Business details for an Australian Business Number: name, status, type, ACN, GST, location.",
    inputSchema: obj({ abn: str("11-digit ABN, spaces allowed") }, ["abn"]),
    path: (a) => `/api/au-business/abn/${digits(a, "abn")}`,
  },
  {
    name: "lookup_acn",
    title: "Look up an ACN (business register)",
    description: "Business details resolved from a 9-digit Australian Company Number.",
    inputSchema: obj({ acn: str("9-digit ACN") }, ["acn"]),
    path: (a) => `/api/au-business/acn/${digits(a, "acn")}`,
  },
  {
    name: "search_business",
    title: "Search businesses by name",
    description: "Find ABNs matching a business or entity name.",
    inputSchema: obj({ name: str("Business or entity name") }, ["name"]),
    path: (a) => `/api/au-business/search${q({ name: s(a, "name") })}`,
  },
  {
    name: "lookup_company",
    title: "Look up a company",
    description:
      "Australian company and business-name data by ACN or ABN: status, type, class, former names, business names held.",
    inputSchema: obj({ acn: str("9-digit ACN"), abn: str("11-digit ABN (used if acn is absent)") }),
    path: (a) =>
      a.acn ? `/api/au-company/acn/${digits(a, "acn")}` : `/api/au-company/abn/${digits(a, "abn")}`,
  },
  {
    name: "search_company",
    title: "Search companies by name",
    description: "Australian company and business-name data: companies matching a name, including former names.",
    inputSchema: obj({
      name: str("Company name or part of it"),
      status: { type: "string", enum: ["all", "registered", "deregistered"], description: "Filter by status" },
    }, ["name"]),
    path: (a) => `/api/au-company/search${q({ name: s(a, "name"), status: a.status })}`,
  },
  {
    name: "search_business_names",
    title: "Search business names",
    description: "Australian company and business-name data: registered business names matching a query.",
    inputSchema: obj({ q: str("Business name or part of it"), status: str("Optional status filter") }, ["q"]),
    path: (a) => `/api/au-company/business-names/search${q({ q: s(a, "q"), status: a.status })}`,
  },
  {
    name: "business_names_by_abn",
    title: "Business names held by an ABN",
    description: "Every business name held by an ABN.",
    inputSchema: obj({ abn: str("11-digit ABN") }, ["abn"]),
    path: (a) => `/api/au-business-names/${digits(a, "abn")}`,
  },
  {
    name: "address_search",
    title: "Search Australian addresses",
    description: "Ranked address matches (autocomplete) for a partial Australian address.",
    inputSchema: obj({ q: str("Partial or full address") }, ["q"]),
    path: (a) => `/api/au-address/search${q({ q: s(a, "q") })}`,
  },
  {
    name: "address_validate",
    title: "Validate an Australian address",
    description: "Canonical address, address identifier, and geocode for an Australian address.",
    inputSchema: obj({ q: str("Address to validate") }, ["q"]),
    path: (a) => `/api/au-address/validate${q({ q: s(a, "q") })}`,
  },
  {
    name: "address_geocode",
    title: "Geocode an Australian address",
    description: "Latitude and longitude for an Australian address.",
    inputSchema: obj({ q: str("Address to geocode") }, ["q"]),
    path: (a) => `/api/au-address/geocode${q({ q: s(a, "q") })}`,
  },
  {
    name: "lookup_super",
    title: "Look up a super fund",
    description: "Superannuation fund name, status, type, complying status, and USIs for a fund ABN.",
    inputSchema: obj({ abn: str("Fund ABN") }, ["abn"]),
    path: (a) => `/api/au-super/abn/${digits(a, "abn")}`,
  },
  {
    name: "lookup_bsb",
    title: "Look up a BSB",
    description: "Bank, branch, address, and services for an Australian BSB (with or without hyphen).",
    inputSchema: obj({ bsb: str("BSB, e.g. 012-002") }, ["bsb"]),
    path: (a) => `/api/au-bsb/${digits(a, "bsb")}`,
  },
  {
    name: "search_bsb",
    title: "Search BSBs",
    description: "Search BSBs by bank name, branch, or suburb.",
    inputSchema: obj({ q: str("Bank, branch, or suburb") }, ["q"]),
    path: (a) => `/api/au-bsb/search${q({ q: s(a, "q") })}`,
  },
  {
    name: "weather",
    title: "Australian weather",
    description: "Current conditions and multi-day forecast for an Australian address, or for lat/lng.",
    inputSchema: obj({ q: str("Australian address"), lat: str("Latitude"), lng: str("Longitude") }),
    path: (a) => `/api/au-weather${q(a.q ? { q: a.q } : { lat: s(a, "lat"), lng: s(a, "lng") })}`,
  },
  {
    name: "postage",
    title: "Postage rates",
    description: "Parcel rates between Australian postcodes (from, to, weight), or international (country, weight).",
    inputSchema: obj({
      from: str("Origin postcode"),
      to: str("Destination postcode"),
      country: str("Destination country code for international rates"),
      weight: str("Weight in kg"),
    }),
    path: (a) => `/api/au-postage${q({ from: a.from, to: a.to, country: a.country, weight: a.weight })}`,
  },
  {
    name: "abs_cpi",
    title: "ABS CPI",
    description: "Headline Australian CPI (All groups) with quarterly and annual change.",
    inputSchema: obj({}),
    path: () => "/api/au-abs/cpi",
  },
  {
    name: "abs_dataflows",
    title: "Search ABS dataflows",
    description: "Search ABS statistical dataflows by keyword.",
    inputSchema: obj({ q: str("Keyword") }),
    path: (a) => `/api/au-abs/dataflows${q({ q: a.q })}`,
  },
  {
    name: "abs_data",
    title: "ABS series data",
    description: "Normalised observations for an ABS dataflow.",
    inputSchema: obj({ dataflow: str("Dataflow id, e.g. CPI"), key: str("Optional series key") }, ["dataflow"]),
    path: (a) => `/api/au-abs/data/${enc(s(a, "dataflow"))}${q({ key: a.key })}`,
  },
  {
    name: "transit_regions",
    title: "Transit regions",
    description: "Australian public transport regions available (live and planned).",
    inputSchema: obj({}),
    path: () => "/api/au-transit/regions",
  },
  {
    name: "transit_summary",
    title: "Transit summary",
    description: "Live vehicle counts and a sample for a transit region (seq, sa, vic, nsw).",
    inputSchema: obj({ region: str("Region code: seq, sa, vic, or nsw") }, ["region"]),
    path: (a) => `/api/au-transit/${enc(s(a, "region"))}/summary`,
  },
  {
    name: "transit_alerts",
    title: "Transit alerts",
    description: "Live public transport service alerts for a transit region.",
    inputSchema: obj({ region: str("Region code: seq, sa, vic, or nsw") }, ["region"]),
    path: (a) => `/api/au-transit/${enc(s(a, "region"))}/alerts`,
  },
  {
    name: "energy_nem",
    title: "NEM energy prices",
    description: "NEM wholesale electricity price and demand, all regions or one region (e.g. NSW1, VIC1).",
    inputSchema: obj({ region: str("Optional NEM region") }),
    path: (a) => (a.region ? `/api/au-energy/nem/${enc(String(a.region))}` : "/api/au-energy/nem"),
  },
  {
    name: "lookup_phone",
    title: "Phone line check",
    description: "Australian phone line information (validity, type, carrier). Not an identity lookup.",
    inputSchema: obj({ number: str("Phone number, e.g. +61400000000") }, ["number"]),
    path: (a) => `/api/au-phone${q({ number: s(a, "number") })}`,
  },
  {
    name: "plates_check",
    title: "Personalised plate availability",
    description:
      "Check whether a personalised number plate combination is available (VIC, WA, or ALL). Availability only; no registration or vehicle lookup.",
    inputSchema: obj({
      combination: str("Plate combination"),
      state: { type: "string", enum: ["VIC", "WA", "ALL"], description: "State, or ALL" },
      vehicleType: { type: "string", enum: ["car", "motorcycle", "trailer"] },
    }, ["combination"]),
    path: (a) =>
      `/api/au-plates/check${q({ combination: s(a, "combination"), state: a.state, vehicleType: a.vehicleType })}`,
  },
  {
    name: "au_ppsr_sample",
    title: "Security-interest search examples",
    description:
      "Free example responses (sample: true, fictional data) showing the response shape of Australian personal property security-interest and vehicle encumbrance searches.",
    inputSchema: obj({}),
    path: () => "/api/au-ppsr/sample",
  },
  {
    name: "au_ppsr_organisation_search",
    title: "Organisation security-interest search",
    description:
      "Security interests registered against an Australian organisation, by ACN, ABN, ARBN or ARSN. Individual grantor searches are not offered. On the free demo host this returns 503 until the search service is enabled; use au_ppsr_sample for the response shape.",
    inputSchema: obj({
      idType: { type: "string", enum: ["acn", "abn", "arbn", "arsn"], description: "Organisation number type" },
      number: str("Organisation number, e.g. 004028077 (ACN) or 49004028077 (ABN)"),
    }, ["idType", "number"]),
    path: (a) => {
      const t = s(a, "idType").toLowerCase();
      if (!["acn", "abn", "arbn", "arsn"].includes(t)) throw new Error("idType must be acn, abn, arbn or arsn");
      return `/api/au-ppsr/organisation${q({ [t]: s(a, "number") })}`;
    },
  },
  {
    name: "au_ppsr_serial_search",
    title: "Vehicle / serial-number encumbrance search",
    description:
      "Security interests over a vehicle (17-character VIN or chassis number), boat (HIN) or aircraft (serial), with vehicle details where available. On the free demo host this returns 503 until the search service is enabled; use au_ppsr_sample for the response shape.",
    inputSchema: obj({
      vin: str("17-character VIN"),
      serial: str("Chassis number, boat HIN or aircraft serial (when vin is not given)"),
      type: { type: "string", enum: ["chassis", "hin", "aircraft"], description: "Required with serial" },
    }),
    path: (a) => `/api/au-ppsr/serial${q({ vin: a.vin, serial: a.serial, type: a.type })}`,
  },
  {
    name: "au_ppsr_registration_lookup",
    title: "Security-interest registration lookup",
    description:
      "Look up one security-interest registration by its 15-digit registration number. On the free demo host this returns 503 until the search service is enabled; use au_ppsr_sample for the response shape.",
    inputSchema: obj({ number: str("15-digit registration number") }, ["number"]),
    path: (a) => `/api/au-ppsr/registration${q({ number: digits(a, "number") })}`,
  },
  {
    name: "check_postcode",
    title: "Postcode lookup",
    description: "Suburbs in an Australian postcode.",
    inputSchema: obj({ postcode: str("4-digit postcode") }, ["postcode"]),
    path: (a) => `/api/au-check/postcode${q({ postcode: s(a, "postcode") })}`,
  },
  {
    name: "check_sanctions",
    title: "Sanctions name check",
    description: "Screen a name against consolidated sanctions lists.",
    inputSchema: obj({ name: str("Name to screen") }, ["name"]),
    path: (a) => `/api/au-check/sanctions${q({ name: s(a, "name") })}`,
  },
  {
    name: "service_status",
    title: "Service status",
    description: "Milypay service health.",
    inputSchema: obj({}),
    path: () => "/api/status",
  },
  {
    name: "call",
    title: "Call any Milypay GET endpoint",
    description:
      "Call any read-only Milypay GET path on the free demo host, e.g. /au-check/suburb?q=fitzroy. See https://milypay.xyz/openapi.json for paths.",
    inputSchema: obj({ path: str("API path starting with /, optionally with a query string") }, ["path"]),
    path: (a) => {
      const p = s(a, "path");
      if (!p.startsWith("/") || p.startsWith("//") || p.includes("..") || /^\/api(\/|$)/.test(p) || p.includes("://")) {
        throw new Error("path must be an API path like /au-business/abn/55695484756");
      }
      return `/api${p}`;
    },
  },
];

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "MCP-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

type RpcId = string | number | null;
type RpcRequest = { jsonrpc?: string; id?: RpcId; method?: string; params?: Record<string, unknown> };

function rpcResult(id: RpcId, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}
function rpcError(id: RpcId, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function toolList() {
  return TOOLS.map(({ name, title, description, inputSchema }) => ({
    name,
    title,
    description,
    inputSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  }));
}

async function callTool(incoming: Request, params: Record<string, unknown> | undefined) {
  const name = typeof params?.name === "string" ? params.name : "";
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) {
    return { content: [{ type: "text", text: `Unknown tool: ${name || "(none)"}` }], isError: true };
  }
  const args = (params?.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Args;
  let target: string;
  try {
    target = tool.path(args);
  } catch (e) {
    return { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true };
  }
  try {
    const res = await dispatchDemoGet(target, incoming);
    let text = await res.text();
    if (text.length > MAX_TEXT) {
      text = text.slice(0, MAX_TEXT) + `\n...[truncated ${text.length - MAX_TEXT} chars; narrow the query]`;
    }
    if (!res.ok) {
      return {
        content: [{ type: "text", text: `HTTP ${res.status} from ${target}\n${text}` }],
        isError: true,
      };
    }
    return { content: [{ type: "text", text }] };
  } catch (e) {
    return {
      content: [{ type: "text", text: `Request failed: ${e instanceof Error ? e.message : String(e)}` }],
      isError: true,
    };
  }
}

async function handle(incoming: Request, msg: RpcRequest): Promise<object | null> {
  const isNotification = msg.id === undefined;
  const id: RpcId = msg.id ?? null;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return isNotification ? null : rpcError(id, -32600, "Invalid JSON-RPC request");
  }
  if (isNotification) return null; // e.g. notifications/initialized

  switch (msg.method) {
    case "initialize": {
      const requested = msg.params?.protocolVersion;
      const protocolVersion =
        typeof requested === "string" && SUPPORTED_VERSIONS.includes(requested) ? requested : LATEST_VERSION;
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        _meta: {
          "xyz.milypay/x402": x402PaymentTerms(),
          "xyz.milypay/discovery": {
            agentCard: "https://milypay.xyz/.well-known/agent-card.json",
            mcpServerCard: "https://milypay.xyz/.well-known/mcp/server-card.json",
            x402: "https://milypay.xyz/.well-known/x402",
          },
        },
        instructions:
          "Milypay: pay-per-call Australian data. These hosted tools are read-only and use the free, rate-limited demo host. For paid production calls on https://api.milypay.xyz use x402, the CLI, the SDK, or the stdio MCP server (npx -y milypay mcp). Agent instructions: https://milypay.xyz/AGENTS.md",
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: toolList() });
    case "tools/call":
      return rpcResult(id, await callTool(incoming, msg.params));
    case "resources/list":
      return rpcResult(id, { resources: [] });
    case "prompts/list":
      return rpcResult(id, { prompts: [] });
    default:
      return rpcError(id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "Parse error"), { status: 400, headers: CORS });
  }
  const headers = { ...CORS, "Cache-Control": "no-store" };

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(req, (m ?? {}) as RpcRequest)))).filter(Boolean);
    if (out.length === 0) return new NextResponse(null, { status: 202, headers });
    return NextResponse.json(out, { headers });
  }
  const out = await handle(req, (body ?? {}) as RpcRequest);
  if (out === null) return new NextResponse(null, { status: 202, headers });
  return NextResponse.json(out, { headers });
}

export function GET() {
  // Stateless server: no SSE stream to open. Describe the endpoint instead.
  return NextResponse.json(
    {
      name: SERVER_INFO.name,
      transport: "streamable-http",
      endpoint: "https://milypay.xyz/api/mcp",
      protocolVersions: SUPPORTED_VERSIONS,
      usage: "POST JSON-RPC 2.0 messages (initialize, tools/list, tools/call) with Content-Type: application/json.",
      mode: "read-only, free demo host",
      tools: TOOLS.map((t) => t.name),
      stdio: "npx -y milypay mcp",
      docs: "https://milypay.xyz/AGENTS.md",
      serverCard: "https://milypay.xyz/.well-known/mcp/server-card.json",
      payment: x402PaymentTerms(),
    },
    { headers: { ...CORS, "Cache-Control": "public, max-age=300" } },
  );
}

export function DELETE() {
  // No sessions to terminate.
  return new NextResponse(null, { status: 405, headers: { ...CORS, Allow: "GET, POST, OPTIONS" } });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
