/**
 * OpenAPI 3.1 document for Milypay (agent discovery).
 * Prices are fields on PRICE. src/lib/price-catalog.test.ts checks this list against the manifest and the route handlers.
 */

import { NextResponse } from "next/server";
import { PRICE, VARIABLE_PRICE } from "@/lib/prices";

export const dynamic = "force-static";

type Param = Record<string, unknown>;

type Ep = {
  method: string;
  path: string;
  price: string;
  description: string;
  /** Explicit OpenAPI parameters; override generated ones with the same name. */
  params?: Param[];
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
  { method: "GET", path: "/au-business/abn/{abn}", price: PRICE.businessAbn, description: "Australian business by ABN (ABR)." },
  { method: "GET", path: "/au-business/acn/{acn}", price: PRICE.businessAcn, description: "Australian business by ACN (ABR)." },
  { method: "GET", path: "/au-business/search", price: PRICE.businessSearch, description: "ABN name search." },
  { method: "GET", path: "/au-company/acn/{acn}", price: PRICE.companyLookup, description: "Australian company by ACN: status, deregistration date, former names, business names, change history.", params: [{ name: "acn", in: "path", required: true, schema: { type: "string", pattern: "^[0-9 ]{9,11}$" }, description: "9-digit ACN; spaces allowed. Bad check digit returns 400 before payment." }] },
  { method: "GET", path: "/au-company/abn/{abn}", price: PRICE.companyLookup, description: "Australian company by ABN.", params: [{ name: "abn", in: "path", required: true, schema: { type: "string", pattern: "^[0-9 ]{11,14}$" }, description: "11-digit ABN; spaces allowed. Bad checksum returns 400 before payment." }] },
  { method: "GET", path: "/au-company/search?name={name}&status={status}&limit={limit}", price: PRICE.companySearch, description: "Company name search (current and former names).", params: [{ name: "name", in: "query", required: true, schema: { type: "string", minLength: 2 } }, { name: "status", in: "query", required: false, schema: { type: "string", enum: ["all", "registered", "deregistered"], default: "all" } }] },
  { method: "GET", path: "/au-company/deregistered?q={q}&limit={limit}", price: PRICE.companySearch, description: "Deregistered companies by name.", params: [{ name: "q", in: "query", required: true, schema: { type: "string", minLength: 2 } }] },
  { method: "GET", path: "/au-company/business-names/search?q={q}&status={status}&limit={limit}", price: PRICE.companySearch, description: "Australian business-name search.", params: [{ name: "q", in: "query", required: true, schema: { type: "string", minLength: 2 } }, { name: "status", in: "query", required: false, schema: { type: "string", enum: ["all", "registered", "cancelled"], default: "all" } }] },
  { method: "GET", path: "/au-business-names/{abn}", price: PRICE.companyLookup, description: "Business names held by an ABN." },
  { method: "GET", path: "/au-company", price: PRICE.free, description: "Free company-data catalogue." },
  { method: "GET", path: "/au-company/sample", price: PRICE.free, description: "Free company-data sample responses." },
  { method: "GET", path: "/au-company-report", price: PRICE.companyReport, description: "Official Australian company extract." },
  { method: "GET", path: "/au-company-extract", price: PRICE.free, description: "Company extract catalogue (test mode)." },
  { method: "GET", path: "/au-company-extract/search", price: PRICE.extractSearch, description: "Organisation name search (test mode)." },
  { method: "GET", path: "/au-company-extract/company/{nni}", price: PRICE.extractDetails, description: "Company details + purchasable flags (test mode)." },
  { method: "GET", path: "/au-company-extract/business/{nni}", price: PRICE.extractDetails, description: "Business name details (test mode)." },
  { method: "POST", path: "/au-company-extract/purchase", price: PRICE.extractCurrent, description: "Buy a company extract (test: 0.10 current / 0.20 historical). Returns extractId + buyer token." },
  { method: "GET", path: "/au-company-extract/status/{id}", price: PRICE.free, description: "Extract status (buyer token required)." },
  { method: "GET", path: "/au-company-extract/extract/{id}", price: PRICE.free, description: "Download extract JSON / PDF (buyer token required)." },
  { method: "GET", path: "/au-address/validate", price: PRICE.address, description: "Validate Australian address (G-NAF)." },
  { method: "GET", path: "/au-address/search", price: PRICE.address, description: "Address autocomplete (G-NAF)." },
  { method: "GET", path: "/au-address/geocode", price: PRICE.address, description: "Geocode Australian address." },
  { method: "GET", path: "/au-super/abn/{abn}", price: PRICE.superAbn, description: "Super fund by ABN." },
  { method: "GET", path: "/au-weather", price: PRICE.weather, description: "Weather for AU address or lat/lng." },
  { method: "GET", path: "/au-postage", price: PRICE.postage, description: "Parcel rates and service options." },
  { method: "GET", path: "/au-bsb/{bsb}", price: PRICE.bsb, description: "BSB lookup (AusPayNet)." },
  { method: "GET", path: "/au-bsb/search", price: PRICE.bsbSearch, description: "Search BSBs." },
  { method: "GET", path: "/au-abs/dataflows", price: PRICE.absDataflows, description: "Search ABS dataflows." },
  { method: "GET", path: "/au-abs/dataflow/{id}", price: PRICE.absDataflow, description: "ABS dataflow metadata." },
  { method: "GET", path: "/au-abs/data/{dataflow}", price: PRICE.absData, description: "ABS series observations." },
  { method: "GET", path: "/au-abs/cpi", price: PRICE.absCpi, description: "Headline CPI." },
  { method: "GET", path: "/au-energy", price: PRICE.energy, description: "Energy catalogue." },
  { method: "GET", path: "/au-energy/nem", price: PRICE.energyNem, description: "NEM live all regions." },
  { method: "GET", path: "/au-energy/nem/{region}", price: PRICE.energyNemRegion, description: "NEM live one region." },
  { method: "GET", path: "/au-energy/notices", price: PRICE.energyNotices, description: "AEMO market notices." },
  { method: "GET", path: "/au-transit/regions", price: PRICE.transitRegions, description: "Transit regions." },
  { method: "GET", path: "/au-transit/{region}/vehicles", price: PRICE.transitLive, description: "Live vehicles GTFS-RT.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, transitLimit(50, 200)] },
  { method: "GET", path: "/au-transit/{region}/trip-updates", price: PRICE.transitLive, description: "Trip updates GTFS-RT.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, TRANSIT_STOP, transitLimit(40, 150)] },
  { method: "GET", path: "/au-transit/{region}/alerts", price: PRICE.transitStatus, description: "Service alerts.", params: [TRANSIT_REGION, TRANSIT_MODE, TRANSIT_ROUTE, transitLimit(30, 100)] },
  { method: "GET", path: "/au-transit/{region}/summary", price: PRICE.transitStatus, description: "Region feed summary.", params: [TRANSIT_REGION, TRANSIT_SUMMARY_MODE] },
  { method: "GET", path: "/au-check", price: PRICE.check, description: "Verification-checks catalogue." },
  { method: "GET", path: "/au-check/postcode", price: PRICE.checkPostcode, description: "Suburbs in a postcode." },
  { method: "GET", path: "/au-check/reverse", price: PRICE.checkReverse, description: "Reverse geocode." },
  { method: "GET", path: "/au-check/suburb", price: PRICE.checkSuburb, description: "Suburb autocomplete." },
  { method: "GET", path: "/au-check/activity", price: PRICE.checkActivity, description: "ANZSIC activity search." },
  { method: "GET", path: "/au-check/company-name", price: PRICE.checkCompanyName, description: "Company name availability." },
  { method: "GET", path: "/au-check/business-name", price: PRICE.checkBusinessName, description: "Business name availability." },
  { method: "GET", path: "/au-check/sanctions", price: PRICE.checkSanctions, description: "Sanctions screening." },
  { method: "GET", path: "/au-check/director-id", price: PRICE.checkDirectorId, description: "Director ID checksum." },
  { method: "GET", path: "/au-check/tfn", price: PRICE.checkTfn, description: "TFN checksum." },
  { method: "GET", path: "/au-check/email", price: PRICE.checkEmail, description: "Email validation." },
  { method: "GET", path: "/au-phone", price: PRICE.phone, description: "Phone line intel." },
  { method: "GET", path: "/au-phone/{e164}", price: PRICE.phone, description: "Phone line intel by path." },
  { method: "GET", path: "/au-rides", price: PRICE.rides, description: "Rides catalogue (quote-only)." },
  { method: "GET", path: "/au-rides/quote", price: PRICE.ridesQuote, description: "Ride-hail price estimates.", params: [coord("start_lat"), coord("start_lng"), coord("end_lat"), coord("end_lng"), { name: "seat_count", in: "query", required: false, schema: { type: "integer", minimum: 1 }, description: "Number of seats." }] },
  { method: "GET", path: "/au-rides/eta", price: PRICE.ridesEta, description: "Ride-hail pickup ETAs.", params: [coord("start_lat"), coord("start_lng"), { name: "product_id", in: "query", required: false, schema: { type: "string" }, description: "Limit to one product id (from /au-rides/products)." }] },
  { method: "GET", path: "/au-rides/products", price: PRICE.ridesProducts, description: "Ride-hail products at a point.", params: [coord("lat"), coord("lng")] },
  { method: "GET", path: "/domains", price: PRICE.domains, description: "Domain catalogue." },
  { method: "GET", path: "/domains/check", price: PRICE.domainsCheck, description: "Domain availability." },
  { method: "GET", path: "/domains/quote", price: PRICE.domainsQuote, description: "Domain register quote." },
  { method: "POST", path: "/domains/register", price: VARIABLE_PRICE, description: "Register domain after x402." },
  { method: "GET", path: "/ramp/moneygram", price: PRICE.free, description: "MoneyGram funding status." },
  { method: "POST", path: "/ramp/moneygram/session", price: PRICE.free, description: "MoneyGram sandbox session." },
  { method: "GET", path: "/au-plates", price: PRICE.plates, description: "Number plate checker catalogue." },
  { method: "GET", path: "/au-plates/check", price: PRICE.platesCheck, description: "Number plate availability (one state 0.01, state=ALL 0.05)." },
  { method: "GET", path: "/stats", price: PRICE.free, description: "Usage stats (GA4 + npm)." },
  { method: "GET", path: "/status", price: PRICE.free, description: "Service health." },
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

const COMPANY_DATA_PATHS = [
  "/au-company/acn/{acn}",
  "/au-company/abn/{abn}",
  "/au-company/search",
  "/au-company/deregistered",
  "/au-company/business-names/search",
  "/au-business-names/{abn}",
  "/au-company/sample",
  "/au-company",
];

function applyCompanyDataDocs(paths: Record<string, Record<string, unknown>>) {
  for (const p of COMPANY_DATA_PATHS) {
    const op = paths[p]?.get as Record<string, unknown> | undefined;
    if (!op) continue;
    const responses = op.responses as Record<string, unknown>;
    responses["200"] = {
      description: "Success. Every body carries attribution (string), licence ({ name, url, terms, datasets[] }) and asAt (data date). Reuse terms: https://milypay.xyz/terms#data-licences",
      content: { "application/json": { schema: { type: "object", required: ["attribution", "licence"], additionalProperties: true } } },
    };
    if (p === "/au-company" || p === "/au-company/sample") {
      delete responses["402"];
      op.description = `${op.summary as string} Free; no payment.`;
      continue;
    }
    responses["400"] = { description: "Invalid ACN/ABN (format or checksum), empty query or bad status filter. Returned before any payment challenge." };
    responses["404"] = { description: "Not in the current snapshot. Not settled." };
    responses["503"] = { description: "Data store unavailable. Not settled." };
  }
}

function pathToOpenApi(path: string): {
  pathKey: string;
  parameters: Array<Record<string, unknown>>;
} {
  const parameters: Array<Record<string, unknown>> = [];
  // strip query for path key
  const [pathOnly, query] = path.split("?");
  const pathKey = pathOnly;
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
    if (!paths[pathKey]) paths[pathKey] = {};
    paths[pathKey][method] = {
      summary: ep.description,
      description: `${ep.description} x402 price ≈ $${ep.price} (same human amount on Solana and Base). Unpaid calls return HTTP 402 with PAYMENT-REQUIRED.`,
      operationId: `${method}_${pathKey.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")}`,
      tags: ["Milypay"],
      parameters: parameters.length ? parameters : undefined,
      responses: {
        "200": {
          description: "Success (JSON)",
          content: {
            "application/json": {
              schema: { type: "object", additionalProperties: true },
            },
          },
        },
        "402": {
          description: "Payment Required (x402). Pay then retry with PAYMENT-SIGNATURE. accepts[] also lists private-exact entries (Helius Rings, beta: confidential, not anonymous).",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  code: { type: "string", example: "payment_required" },
                  price: { type: "string" },
                  funding: { type: "object", additionalProperties: true },
                },
              },
            },
          },
        },
      },
      "x-x402-price": ep.price,
    };
  }
  applyPlateDocs(paths);
  applyCompanyDataDocs(paths);

  return {
    openapi: "3.1.0",
    info: {
      title: "Milypay API",
      version: "1.0.0",
      summary: "Australian data for AI agents over x402",
      description:
        "Milypay is the x402 service provider for the Australian market. Pay-per-call Australian business, company and business-name data, G-NAF, ABS, transit, energy, and more. Settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM). No API keys. Docs: https://milypay.xyz/agents.md",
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
      securitySchemes: {
        x402: {
          type: "apiKey",
          in: "header",
          name: "PAYMENT-SIGNATURE",
          description:
            "x402 v2 payment proof (PAYMENT-SIGNATURE) after HTTP 402. v1 clients may send the same base64 payload in X-PAYMENT. Scheme exact or private-exact (Helius Rings, beta; https://milypay.xyz/docs/ring). See https://x402.org and https://milypay.xyz/.well-known/x402",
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
