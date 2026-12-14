/**
 * OpenAPI 3.1 document for Milypay (agent discovery).
 * Paths derived from the x402 manifest catalogue.
 */

import { NextResponse } from "next/server";
import { deprecatedKeySchemas } from "./response-aliases";

export const dynamic = "force-static";

type Param = Record<string, unknown>;

type Ep = {
  method: string;
  path: string;
  price: string;
  description: string;
  /** Explicit OpenAPI parameters; override generated ones with the same name. */
  params?: Param[];
  /** False for free samples whose paid route is not switched on. */
  x402?: boolean;
};

// Transit inputs (see src/lib/transit.ts + src/app/api/au-transit/[region]/[feed]/route.ts)
const TRANSIT_REGION: Param = {
  name: "region",
  in: "path",
  required: true,
  schema: { type: "string", enum: ["seq", "sa", "vic", "nsw"] },
  description: "seq (QLD Translink), sa (Adelaide Metro), vic (Transport Victoria), nsw (Transport for NSW). Unknown regions return 404 before any payment challenge.",
};
const TRANSIT_MODE: Param = {
  name: "mode",
  in: "query",
  required: false,
  schema: {
    type: "string",
    enum: ["metro", "tram", "bus", "vline", "buses", "sydneytrains", "nswtrains", "ferries", "lightrail"],
  },
  description: "vic: metro|tram|bus|vline (default metro). nsw: buses|sydneytrains|metro|nswtrains|ferries|lightrail (default buses). Ignored for seq and sa.",
};
const TRANSIT_ROUTE: Param = {
  name: "routeId",
  in: "query",
  required: false,
  schema: { type: "string" },
  description: "Filter by route id (case-insensitive substring). Alias: route.",
};
const TRANSIT_STOP: Param = {
  name: "stopId",
  in: "query",
  required: false,
  schema: { type: "string" },
  description: "Filter stop time updates by stop id (case-insensitive substring). Alias: stop.",
};
const TRANSIT_SUMMARY_MODE: Param = {
  ...TRANSIT_MODE,
  schema: {
    type: "string",
    enum: ["all", "metro", "tram", "bus", "vline", "buses", "sydneytrains", "nswtrains", "ferries", "lightrail"],
  },
  description: `${TRANSIT_MODE.description as string} mode=all fans out across every vic/nsw mode.`,
};
const transitLimit = (def: number, max: number): Param => ({
  name: "limit",
  in: "query",
  required: false,
  schema: { type: "integer", minimum: 1, maximum: max, default: def },
  description: `Max items (1-${max}, default ${def}).`,
});
const coord = (name: string, required = true): Param => ({
  name,
  in: "query",
  required,
  schema: { type: "number", minimum: -180, maximum: 180 },
  description: `${name.includes("lat") ? "Latitude" : "Longitude"} (decimal degrees).`,
});

// Keep in sync with src/app/api/x402-manifest/route.ts endpoints
const ENDPOINTS: Ep[] = [
  { method: "GET", path: "/au-business/abn/{abn}", price: "0.002", description: "Australian business by ABN (ABR)." },
  { method: "GET", path: "/au-business/acn/{acn}", price: "0.002", description: "Australian business by ACN (ABR)." },
  { method: "GET", path: "/au-business/search", price: "0.004", description: "ABN name search." },
  { method: "GET", path: "/au-business/business-names?name={name}", price: "0", x402: false, description: "Registered business name search. Source: Australian Business Register." },
  { method: "GET", path: "/au-company/acn/{acn}", price: "0.002", description: "ASIC company by ACN." },
  { method: "GET", path: "/au-company/acn/{acn}/status", price: "0", x402: false, description: "Deregistered company status. Source: ASIC Company Dataset." },
  { method: "GET", path: "/au-company/acn/{acn}/history", price: "0", x402: false, description: "Company name and status history. Source: ASIC Company Dataset." },
  { method: "GET", path: "/au-company/search", price: "0.004", description: "ASIC company name search." },
  { method: "GET", path: "/au-company-report", price: "12.00", description: "Official ASIC company extract." },
  { method: "GET", path: "/au-asic-extract", price: "0", description: "ASIC extract catalogue (test mode; extract body is dummy data)." },
  { method: "GET", path: "/au-asic-extract/search", price: "0.005", description: "ASIC organisation name search (UAT test mode)." },
  { method: "GET", path: "/au-asic-extract/company/{nni}", price: "0.005", description: "ASIC company details + purchasable flags (UAT test mode)." },
  { method: "GET", path: "/au-asic-extract/business/{nni}", price: "0.005", description: "ASIC business name details (UAT test mode)." },
  { method: "POST", path: "/au-asic-extract/purchase", price: "0.10", description: "Buy ASIC extract (UAT test: 0.10 current / 0.20 historical). Returns extractId + buyer token." },
  { method: "GET", path: "/au-asic-extract/status/{id}", price: "0", description: "Extract status (buyer token required)." },
  { method: "GET", path: "/au-asic-extract/extract/{id}", price: "0", description: "Download extract JSON / PDF (buyer token required)." },
  { method: "GET", path: "/au-address/validate", price: "0.004", description: "Validate Australian address (G-NAF)." },
  { method: "GET", path: "/au-address/search", price: "0.004", description: "Address autocomplete (G-NAF)." },
  { method: "GET", path: "/au-address/geocode", price: "0.004", description: "Geocode Australian address." },
  { method: "GET", path: "/au-super/abn/{abn}", price: "0.002", description: "Super fund by ABN (ATO)." },
  { method: "GET", path: "/au-weather", price: "0.001", description: "Weather for AU address or lat/lng." },
  { method: "GET", path: "/au-postage", price: "0.002", description: "Australia Post parcel rates." },
  { method: "GET", path: "/au-bsb/{bsb}", price: "0.002", description: "BSB lookup (AusPayNet)." },
  { method: "GET", path: "/au-bsb/search", price: "0.004", description: "Search BSBs." },
  { method: "GET", path: "/au-abs/dataflows", price: "0.002", description: "Search ABS dataflows." },
  { method: "GET", path: "/au-abs/dataflow/{id}", price: "0.002", description: "ABS dataflow metadata." },
  { method: "GET", path: "/au-abs/data/{dataflow}", price: "0.005", description: "ABS series observations." },
  { method: "GET", path: "/au-abs/cpi", price: "0.003", description: "Headline CPI." },
  { method: "GET", path: "/au-energy", price: "0.001", description: "Energy catalogue." },
  { method: "GET", path: "/au-energy/nem", price: "0.002", description: "NEM live all regions." },
  { method: "GET", path: "/au-energy/nem/{region}", price: "0.002", description: "NEM live one region." },
  { method: "GET", path: "/au-energy/notices", price: "0.002", description: "AEMO market notices." },
  { method: "GET", path: "/au-transit/regions", price: "0.001", description: "Transit regions." },
  { method: "GET", path: "/au-transit/{region}/vehicles", price: "0.003", description: "Live vehicles GTFS-RT.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, transitLimit(50, 200)] },
  { method: "GET", path: "/au-transit/{region}/trip-updates", price: "0.003", description: "Trip updates GTFS-RT.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, TRANSIT_STOP, transitLimit(40, 150)] },
  { method: "GET", path: "/au-transit/{region}/alerts", price: "0.002", description: "Service alerts.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, transitLimit(30, 100)] },
  { method: "GET", path: "/au-transit/{region}/summary", price: "0.002", description: "Region feed summary.", params: [TRANSIT_REGION, TRANSIT_SUMMARY_MODE] },
  { method: "GET", path: "/au-check", price: "0.001", description: "Extra checks catalogue." },
  { method: "GET", path: "/au-check/postcode", price: "0.01", description: "Suburbs in a postcode." },
  { method: "GET", path: "/au-check/reverse", price: "0.01", description: "Reverse geocode." },
  { method: "GET", path: "/au-check/suburb", price: "0.005", description: "Suburb autocomplete." },
  { method: "GET", path: "/au-check/activity", price: "0.005", description: "ANZSIC activity search." },
  { method: "GET", path: "/au-check/company-name", price: "0.01", description: "Company name availability." },
  { method: "GET", path: "/au-check/business-name", price: "0.01", description: "Business name availability." },
  { method: "GET", path: "/au-check/sanctions", price: "0.03", description: "Sanctions screening." },
  { method: "GET", path: "/au-check/director-id", price: "0.01", description: "Director ID checksum." },
  { method: "GET", path: "/au-check/tfn", price: "0.01", description: "TFN checksum." },
  { method: "GET", path: "/au-check/email", price: "0.01", description: "Email validation." },
  { method: "GET", path: "/au-phone", price: "0.05", description: "Phone line intel." },
  { method: "GET", path: "/au-phone/{e164}", price: "0.05", description: "Phone line intel by path." },
  { method: "GET", path: "/au-rides", price: "0.001", description: "Rides catalogue (quote-only)." },
  { method: "GET", path: "/au-rides/quote", price: "0.01", description: "Ride price estimates.", params: [coord("start_lat"), coord("start_lng"), coord("end_lat"), coord("end_lng"), { name: "seat_count", in: "query", required: false, schema: { type: "integer", minimum: 1 }, description: "Number of seats." }] },
  { method: "GET", path: "/au-rides/eta", price: "0.01", description: "Pickup ETAs.", params: [coord("start_lat"), coord("start_lng"), { name: "product_id", in: "query", required: false, schema: { type: "string" }, description: "Limit to one product id (from /au-rides/products)." }] },
  { method: "GET", path: "/au-rides/products", price: "0.005", description: "Ride products at a point.", params: [coord("lat"), coord("lng")] },
  { method: "GET", path: "/domains", price: "0.001", description: "Domain catalogue." },
  { method: "GET", path: "/domains/check", price: "0.01", description: "Domain availability." },
  { method: "GET", path: "/domains/quote", price: "0.01", description: "Domain register quote." },
  { method: "POST", path: "/domains/register", price: "variable", description: "Register domain after x402." },
  { method: "GET", path: "/ramp/moneygram", price: "0", description: "Wallet funding status." },
  { method: "POST", path: "/ramp/moneygram/session", price: "0", description: "Sandbox wallet-funding session." },
  { method: "GET", path: "/au-plates", price: "0.001", description: "Number plate checker catalogue." },
  { method: "GET", path: "/au-plates/check", price: "0.01", description: "Number plate availability (one state 0.01, state=ALL 0.05)." },
  { method: "GET", path: "/stats", price: "0", description: "Usage stats (GA4 + npm)." },
  { method: "GET", path: "/status", price: "0", description: "Service health." },
];

// Number plates: explicit params + response schema (src/lib/plates.ts).
const PLATE_CHECK_PARAMS: Array<Record<string, unknown>> = [
  {
    name: "combination",
    in: "query",
    required: true,
    schema: { type: "string", minLength: 1, maxLength: 9, example: "ONESOL" },
    description: "Plate characters. Spaces, dots, middle dots and hyphens are ignored (1·SOL = 1SOL). VIC: 2-6 (motorcycle 2-5). WA: 1-7 with a letter. Invalid input returns 400 before any payment challenge.",
  },
  {
    name: "state",
    in: "query",
    required: false,
    schema: { type: "string", enum: ["VIC", "WA", "NSW", "QLD", "SA", "TAS", "ACT", "NT", "ALL"], default: "VIC" },
    description: "Live: VIC (VPlates), WA (Department of Transport). NSW/QLD/SA/TAS/ACT/NT return 501 state_not_supported before payment. ALL checks every state for 0.05.",
  },
  {
    name: "vehicleType",
    in: "query",
    required: false,
    schema: { type: "string", enum: ["car", "motorcycle", "trailer"], default: "car" },
  },
];
const PLATE_RESULT_SCHEMA = {
  type: "object",
  required: ["combination", "state", "available", "source", "checkedAt", "cached"],
  properties: {
    combination: { type: "string" },
    state: { type: "string" },
    vehicleType: { type: "string" },
    available: { type: ["boolean", "null"] },
    status: { type: "string", enum: ["available", "unavailable", "invalid_format", "unsupported", "error"] },
    source: { type: "string", format: "uri" },
    checkedAt: { type: "string", format: "date-time" },
    cached: { type: "boolean" },
    note: { type: "string" },
  },
};

function applyPlateDocs(paths: Record<string, Record<string, unknown>>) {
  const op = paths["/au-plates/check"]?.get as Record<string, unknown> | undefined;
  if (!op) return;
  op.parameters = PLATE_CHECK_PARAMS;
  op["x-x402-price-all-states"] = "0.05";
  const responses = op.responses as Record<string, unknown>;
  responses["200"] = {
    description: "Availability. Single state: a plate result. state=ALL: { available[], unavailable[], unsupported[], errors[], results[] }.",
    content: { "application/json": { schema: { oneOf: [PLATE_RESULT_SCHEMA, { type: "object", properties: { state: { const: "ALL" }, results: { type: "array", items: PLATE_RESULT_SCHEMA } } }] } } },
  };
  responses["400"] = { description: "Invalid combination, state or vehicleType (no payment challenge)." };
  responses["501"] = { description: "State has no automatable official checker (code state_not_supported; no payment challenge)." };
  responses["502"] = { description: "Upstream checker blocked or failed; payment is not settled." };
  responses["503"] = { description: "Upstream rate-limited or cooling off; retry after retry-after seconds. Not settled." };
}

function applyStatusCompat(paths: Record<string, Record<string, unknown>>) {
  const op = paths["/status"]?.get as { responses?: Record<string, unknown> } | undefined;
  const ok = op?.responses?.["200"] as { content?: { "application/json"?: { schema?: unknown } } } | undefined;
  const json = ok?.content?.["application/json"];
  if (json) json.schema = { $ref: "#/components/schemas/Status" };
}

function pathToOpenApi(path: string): {
  pathKey: string;
  parameters: Array<Record<string, unknown>>;
} {
  const parameters: Array<Record<string, unknown>> = [];
  // strip query for path key
  const [pathOnly, query] = path.split("?");
  let pathKey = pathOnly;
  const paramRe = /\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = paramRe.exec(pathOnly)) !== null) {
    parameters.push({
      name: m[1],
      in: "path",
      required: true,
      schema: { type: "string" },
      description: `Path parameter ${m[1]}`,
    });
  }
  if (query) {
    for (const part of query.split("&")) {
      const [raw] = part.split("=");
      const name = raw.replace(/[{}]/g, "").replace(/^\?/, "");
      if (!name) continue;
      parameters.push({
        name,
        in: "query",
        required: false,
        schema: { type: "string" },
      });
    }
  }
  return { pathKey, parameters };
}

export function buildOpenApi() {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const ep of ENDPOINTS) {
    const { pathKey, parameters: generated } = pathToOpenApi(ep.path);
    const explicit = new Set((ep.params || []).map((p) => p.name));
    const parameters = [...generated.filter((p) => !explicit.has(p.name)), ...(ep.params || [])];
    const method = ep.method.toLowerCase();
    const charges = ep.x402 !== false;
    if (!paths[pathKey]) paths[pathKey] = {};
    const responses: Record<string, unknown> = {
      "200": {
        description: "Success (JSON)",
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
    };
    if (charges) {
      responses["402"] = {
        description:
          "Payment Required. The price is AUD inclusive of GST. Pay, then retry with PAYMENT-SIGNATURE.",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                code: { type: "string", example: "payment_required" },
                price: { type: "string" },
                priceLabel: { type: "string", example: "0.002 AUD incl. GST" },
                funding: { $ref: "#/components/schemas/FundingHint" },
              },
            },
          },
        },
      };
    } else {
      responses["404"] = {
        description: "Paid host: coming soon. The demo host serves the free sample.",
      };
    }
    paths[pathKey][method] = {
      summary: ep.description,
      description: charges
        ? `${ep.description} Price ${ep.price} AUD inclusive of GST. Unpaid calls on the paid host return HTTP 402.`
        : `${ep.description} Free sample on the demo host. Paid access is coming soon and does not return HTTP 402.`,
      operationId: `${method}_${pathKey.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")}`,
      tags: ["Milypay"],
      parameters: parameters.length ? parameters : undefined,
      responses,
      ...(charges ? { "x-x402-price": ep.price } : { "x-paid": "coming_soon" }),
    };
  }
  applyPlateDocs(paths);
  applyStatusCompat(paths);

  return {
    openapi: "3.1.0",
    info: {
      title: "Milypay API",
      version: "1.0.0",
      summary: "Australian data for AI agents over x402",
      description:
        "Milypay is the x402 service provider for the Australian market. Pay-per-call ABR, ASIC, G-NAF, ABS, transit, energy, and more. Prices are AUD inclusive of GST. No API keys. Docs: https://milypay.xyz/agents.md",
      contact: {
        name: "Milysec",
        url: "https://milysec.com",
        email: "gm@milysec.com",
      },
      license: {
        name: "Proprietary",
        url: "https://milypay.xyz",
      },
    },
    externalDocs: {
      description: "Agents guide",
      url: "https://milypay.xyz/agents.md",
    },
    servers: [
      {
        url: "https://api.milypay.xyz",
        description: "Paid API host (x402)",
      },
      {
        url: "https://milypay.xyz/api",
        description: "Demo host (free, rate-limited)",
      },
    ],
    tags: [
      {
        name: "Milypay",
        description: "Australian agent data + payments",
      },
    ],
    paths,
    components: {
      schemas: deprecatedKeySchemas(),
      securitySchemes: {
        x402: {
          type: "apiKey",
          in: "header",
          name: "PAYMENT-SIGNATURE",
          description:
            "x402 v2 payment proof (PAYMENT-SIGNATURE) after HTTP 402. v1 clients may send the same base64 payload in X-PAYMENT. See https://x402.org and https://milypay.xyz/.well-known/x402",
        },
      },
    },
    security: [],
    "x-milypay": {
      brand: "Milypay",
      x402Manifest: "https://milypay.xyz/.well-known/x402",
      agents: "https://milypay.xyz/agents.md",
      llms: "https://milypay.xyz/llms.txt",
      mcp: "npx milypay mcp",
      cli: "npx milypay",
      sdk: "npm i milypay-sdk",
      fund: "https://milypay.xyz/fund",
      dashboard: "https://milypay.xyz/dashboard",
      privateRail: {
        scheme: "private-exact",
        rail: "helius-rings",
        label: "beta",
        privacy: "confidential, not anonymous",
        assets: ["USDC", "AUDD"],
        docs: "https://milypay.xyz/docs/ring",
      },
    },
  };
}

export function openApiResponse() {
  return NextResponse.json(buildOpenApi(), {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
