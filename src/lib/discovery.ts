// A2A / MCP discovery metadata for Milypay.
//
// Served at:
//   /.well-known/agent-card.json, /.well-known/agent.json  -> A2A Agent Card
//   /.well-known/mcp/server-card.json, /server.json, /api/mcp-server-card -> MCP Server Card
//
// Public copy rule: describe capabilities generically; never name upstream
// suppliers, data sources, licensors, partners, or facilitators here.

import { SOLANA_ASSET_DEFAULTS } from "./settlement-rails.ts";
import { BASE_AUDM, BASE_MAINNET_CAIP2, BASE_USDC } from "./base.ts";

export const SITE = "https://milypay.xyz";
export const PAID_HOST = "https://api.milypay.xyz";
export const DEMO_HOST = "https://milypay.xyz/api";
export const SOLANA_MAINNET_CAIP2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const SOLANA_PAY_TO = "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA";
export const BASE_PAY_TO = "0xCf7a926337018317F782916e82CAC1139d0dc3B5";
export const MCP_SERVER_VERSION = "0.3.1";

/** Live hosted MCP tools (POST /api/mcp tools/list), read-only on the demo host. */
export const HOSTED_MCP_TOOLS = [
  "list_services",
  "au_property_due_diligence",
  "lookup_abn",
  "lookup_acn",
  "search_business",
  "lookup_company",
  "search_company",
  "search_business_names",
  "business_names_by_abn",
  "address_search",
  "address_validate",
  "address_geocode",
  "lookup_super",
  "lookup_bsb",
  "search_bsb",
  "weather",
  "postage",
  "abs_cpi",
  "abs_dataflows",
  "abs_data",
  "transit_regions",
  "transit_summary",
  "transit_alerts",
  "energy_nem",
  "lookup_phone",
  "plates_check",
  "au_ppsr_sample",
  "au_ppsr_organisation_search",
  "au_ppsr_serial_search",
  "au_ppsr_registration_lookup",
  "check_postcode",
  "check_sanctions",
  "service_status",
  "call",
] as const;

const SOLANA_ASSET_NAMES: Record<string, string> = {
  USDC: "USD Coin",
  USDT: "Tether USD",
  AUDD: "Australian Digital Dollar",
  AUDM: "AUDM",
  dAUD: "dAUD",
};

/** x402 v2 payment terms shared by the A2A and MCP discovery documents. */
export function x402PaymentTerms() {
  return {
    protocol: "x402",
    x402Version: 2,
    scheme: "exact",
    paidHost: PAID_HOST,
    demoHost: DEMO_HOST,
    demoHostNote: "The demo host is free and rate-limited; it never returns a 402.",
    flow: [
      `Request a paid endpoint on ${PAID_HOST} and receive HTTP 402 Payment Required.`,
      "Decode the base64 JSON PaymentRequired object in the PAYMENT-REQUIRED response header.",
      "Sign a payment for one accepts[] entry and retry the same request with the base64 payload in the PAYMENT-SIGNATURE request header (v1 clients may use X-PAYMENT).",
      "On success the response is HTTP 200 with the settlement receipt base64-encoded in the PAYMENT-RESPONSE header.",
    ],
    headers: {
      challenge: "PAYMENT-REQUIRED",
      payment: "PAYMENT-SIGNATURE",
      legacyPayment: "X-PAYMENT",
      receipt: "PAYMENT-RESPONSE",
    },
    currency: "AUD",
    pricingNote:
      "Prices are AUD amounts including GST, charged at the same human price in the chosen asset. Per-endpoint prices: " +
      `${SITE}/.well-known/x402`,
    networks: [
      {
        network: SOLANA_MAINNET_CAIP2,
        name: "Solana mainnet",
        payTo: SOLANA_PAY_TO,
        feePayer:
          "Solana accepts carry extra.feePayer, the sponsored fee payer for the transaction. Use the value from the live 402 challenge.",
        assets: SOLANA_ASSET_DEFAULTS.map((a) => ({
          symbol: a.symbol,
          name: SOLANA_ASSET_NAMES[a.symbol] ?? a.symbol,
          address: a.defaultMint,
          decimals: a.decimals,
        })),
      },
      {
        network: BASE_MAINNET_CAIP2,
        name: "Base mainnet",
        payTo: BASE_PAY_TO,
        assets: [
          {
            symbol: "USDC",
            name: "USD Coin",
            address: BASE_USDC,
            decimals: 6,
            transferMethod: "eip3009",
          },
          {
            symbol: "AUDM",
            name: "AUDM",
            address: BASE_AUDM,
            decimals: 18,
            transferMethod: "permit2",
          },
        ],
      },
    ],
    custody:
      "Non-custodial: each call is paid directly to the payTo address at request time. Milypay holds no customer balances, deposits, or prepaid credit.",
    manifest: `${SITE}/.well-known/x402`,
  };
}

const DISCOVERY_LINKS = {
  agentCard: `${SITE}/.well-known/agent-card.json`,
  agentCardLegacy: `${SITE}/.well-known/agent.json`,
  mcpServerCard: `${SITE}/.well-known/mcp/server-card.json`,
  x402: `${SITE}/.well-known/x402`,
  x402Manifest: `${SITE}/api/x402-manifest`,
  apiCatalog: `${SITE}/.well-known/api-catalog`,
  openapi: `${SITE}/openapi.json`,
  agents: `${SITE}/agents.md`,
  llms: `${SITE}/llms.txt`,
};

type Skill = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  examples: string[];
  endpoints: string[];
  mcpTools?: string[];
  priceAud: string;
};

const SKILLS: Skill[] = [
  {
    id: "au-business",
    name: "Australian business lookup (ABN)",
    description:
      "Look up an Australian business by ABN or ACN, or search by business or entity name: name, status, type, GST registration, location.",
    tags: ["australia", "abn", "acn", "business"],
    examples: [`GET ${PAID_HOST}/au-business/abn/55695484756`],
    endpoints: ["/au-business/abn/{abn}", "/au-business/acn/{acn}", "/au-business/search?name={name}"],
    mcpTools: ["lookup_abn", "lookup_acn", "search_business"],
    priceAud: "0.002-0.004",
  },
  {
    id: "au-company",
    name: "Australian company and business-name data",
    description:
      "Australian company and business-name data: company lookup by ACN or ABN, company name search, deregistered companies, business-name search, and business names held by an ABN.",
    tags: ["australia", "company", "business-name"],
    examples: [`GET ${PAID_HOST}/au-company/acn/695484756`],
    endpoints: [
      "/au-company/acn/{acn}",
      "/au-company/abn/{abn}",
      "/au-company/search?name={name}",
      "/au-company/deregistered?q={name}",
      "/au-company/business-names/search?q={name}",
      "/au-business-names/{abn}",
    ],
    mcpTools: ["lookup_company", "search_company", "search_business_names", "business_names_by_abn"],
    priceAud: "0.002-0.004",
  },
  {
    id: "au-address",
    name: "Australian address validation and geocoding",
    description: "Validate, autocomplete, and geocode Australian street addresses.",
    tags: ["australia", "address", "geocode"],
    examples: [`GET ${PAID_HOST}/au-address/validate?q=1+Martin+Place+Sydney+NSW+2000`],
    endpoints: ["/au-address/validate?q={address}", "/au-address/search?q={query}", "/au-address/geocode?q={address}"],
    mcpTools: ["address_validate", "address_search", "address_geocode"],
    priceAud: "0.004",
  },
  {
    id: "au-property-due-diligence",
    name: "Australian property due diligence",
    description:
      "Composite due-diligence report combining address validation, ABN, Australian company and business-name data, BSB verification, and sanctions screening. Australian title searches: coming soon.",
    tags: ["australia", "property", "due-diligence"],
    examples: [`GET ${PAID_HOST}/au-property/due-diligence?address=1+Martin+Place+Sydney+NSW+2000`],
    endpoints: ["/au-property/due-diligence"],
    mcpTools: ["au_property_due_diligence"],
    priceAud: "0.04",
  },
  {
    id: "au-banking",
    name: "Australian BSB and super fund lookup",
    description: "Look up or search Australian BSBs (bank, branch, payment methods) and look up super funds by ABN.",
    tags: ["australia", "bsb", "banking", "super"],
    examples: [`GET ${PAID_HOST}/au-bsb/062-000`],
    endpoints: ["/au-bsb/{bsb}", "/au-bsb/search?q={query}", "/au-super/abn/{abn}"],
    mcpTools: ["lookup_bsb", "search_bsb", "lookup_super"],
    priceAud: "0.002-0.004",
  },
  {
    id: "au-statistics",
    name: "Australian statistics, weather, and postage",
    description:
      "Australian statistics (CPI and other published series), current weather and forecast for an address or coordinate, and domestic and international postage rates.",
    tags: ["australia", "statistics", "cpi", "weather", "postage"],
    examples: [`GET ${PAID_HOST}/au-abs/cpi`],
    endpoints: ["/au-abs/cpi", "/au-abs/dataflows", "/au-abs/data/{dataflow}", "/au-weather", "/au-postage"],
    mcpTools: ["abs_cpi", "abs_dataflows", "abs_data", "weather", "postage"],
    priceAud: "0.001-0.005",
  },
  {
    id: "au-live-feeds",
    name: "Australian transit, energy, and phone data",
    description:
      "Live public transport vehicle positions, trip updates, and alerts; live wholesale electricity price, demand, and market notices; phone line intelligence.",
    tags: ["australia", "transit", "energy", "phone"],
    examples: [`GET ${PAID_HOST}/au-transit/vic/alerts`],
    endpoints: ["/au-transit/{region}/{vehicles|trip-updates|alerts|summary}", "/au-energy/nem", "/au-energy/notices", "/au-phone"],
    mcpTools: ["transit_regions", "transit_summary", "transit_alerts", "energy_nem", "lookup_phone"],
    priceAud: "0.001-0.05",
  },
  {
    id: "au-checks",
    name: "Australian verification checks and number plates",
    description:
      "Postcode, suburb, reverse geocode, business activity, company and business name availability, sanctions screening, checksum checks, and personalised number plate availability.",
    tags: ["australia", "verification", "sanctions", "plates"],
    examples: [`GET ${PAID_HOST}/au-check/postcode?postcode=3000`],
    endpoints: ["/au-check/postcode", "/au-check/sanctions?name={name}", "/au-plates/check"],
    mcpTools: ["check_postcode", "check_sanctions", "plates_check"],
    priceAud: "0.005-0.05",
  },
  {
    id: "au-ppsr",
    name: "Australian personal property security-interest and vehicle encumbrance searches",
    description:
      "Search Australian personal property security interests and vehicle encumbrances by organisation grantor (ACN, ABN, ARBN, ARSN), serial number (VIN, chassis, boat HIN, aircraft), or 15-digit registration number, plus free sample responses and search certificate retrieval.",
    tags: ["australia", "ppsr", "security-interest", "encumbrance", "vin"],
    examples: [`GET ${PAID_HOST}/au-ppsr/sample`, `GET ${PAID_HOST}/au-ppsr/organisation?acn=695484756`],
    endpoints: [
      "/au-ppsr",
      "/au-ppsr/sample",
      "/au-ppsr/organisation",
      "/au-ppsr/serial",
      "/au-ppsr/registration",
      "/au-ppsr/searches/{id}",
      "/au-ppsr/searches/{id}/certificates/{certificate}",
    ],
    mcpTools: [
      "au_ppsr_sample",
      "au_ppsr_organisation_search",
      "au_ppsr_serial_search",
      "au_ppsr_registration_lookup",
    ],
    priceAud: "7.50",
  },
];

/** A2A Agent Card (A2A protocol 0.3.x shape). */
export function agentCard() {
  const payment = x402PaymentTerms();
  return {
    protocolVersion: "0.3.0",
    name: "Milypay",
    description:
      "Milypay: pay-per-call Australian data for AI agents over x402 v2 on Solana and Base. Settles in AUD stablecoins (AUDD, AUDM, dAUD) plus USDC and USDT on Solana, and USDC and AUDM on Base. No API keys, no signup. Services are plain HTTPS endpoints: request, receive HTTP 402 with payment terms, pay, retry. A Milysec company.",
    url: PAID_HOST,
    preferredTransport: "HTTP+JSON",
    additionalInterfaces: [
      { url: PAID_HOST, transport: "HTTP+JSON" },
      { url: `${SITE}/api/mcp`, transport: "JSONRPC" },
    ],
    provider: { organization: "Milysec", url: "https://milysec.com" },
    iconUrl: `${SITE}/icon.png`,
    version: MCP_SERVER_VERSION,
    documentationUrl: `${SITE}/agents.md`,
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
      extensions: [
        {
          uri: `${SITE}/.well-known/x402`,
          description:
            "x402 v2 pay-per-call payments. Paid requests return HTTP 402 with a base64 PAYMENT-REQUIRED header; retry with PAYMENT-SIGNATURE. Full terms in params.",
          required: false,
          params: payment,
        },
      ],
    },
    defaultInputModes: ["application/json", "text/plain"],
    defaultOutputModes: ["application/json"],
    skills: SKILLS.map((s) => ({
      id: s.id,
      name: s.name,
      description: `${s.description} Price ${s.priceAud} AUD incl. GST per call on ${PAID_HOST} (x402 v2).`,
      tags: s.tags,
      examples: s.examples,
      inputModes: ["application/json"],
      outputModes: ["application/json"],
      "x-milypay": {
        endpoints: s.endpoints,
        mcpTools: s.mcpTools,
        priceAud: s.priceAud,
      },
    })),
    supportsAuthenticatedExtendedCard: false,
    "x-milypay": {
      paidHost: PAID_HOST,
      demoHost: DEMO_HOST,
      mcp: {
        hosted: { transport: "streamable-http", url: `${SITE}/api/mcp`, mode: "read-only, free demo host" },
        stdio: { transport: "stdio", command: "npx", args: ["-y", "milypay", "mcp"] },
      },
      payment,
      discovery: DISCOVERY_LINKS,
    },
  };
}

/** MCP Server Card describing the hosted Streamable HTTP server and the stdio package. */
export function mcpServerCard() {
  return {
    name: "milypay",
    title: "Milypay",
    description:
      "Australian data APIs for agents over x402 v2: ABN and business lookup, Australian company and business-name data, addresses, BSB, statistics, transit, energy, and more. Hosted Streamable HTTP server (read-only, free demo host) plus a stdio package.",
    vendor: "Milysec",
    version: MCP_SERVER_VERSION,
    homepage: SITE,
    documentation: `${SITE}/mcp`,
    serverInfo: { name: "milypay", version: MCP_SERVER_VERSION },
    transport: "stdio",
    package: "milypay",
    command: "npx",
    args: ["-y", "milypay", "mcp"],
    remotes: [
      {
        type: "streamable-http",
        url: `${SITE}/api/mcp`,
        description: "Hosted MCP server. Read-only tools served from the free, rate-limited demo host.",
      },
    ],
    tools: HOSTED_MCP_TOOLS.map((name) => ({ name })),
    capabilities: { tools: { listChanged: false } },
    authentication: {
      required: false,
      note: "No API keys or accounts. Paid production calls on the paid host settle per request with x402.",
    },
    openapi: `${SITE}/openapi.json`,
    x402: `${SITE}/.well-known/x402`,
    payment: x402PaymentTerms(),
    discovery: DISCOVERY_LINKS,
  };
}

export const DISCOVERY_JSON_HEADERS = {
  "Cache-Control": "public, max-age=3600",
  "Access-Control-Allow-Origin": "*",
} as const;
