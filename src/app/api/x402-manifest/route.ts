import { NextResponse } from "next/server";
import { PRICE, VARIABLE_PRICE } from "@/lib/prices";
import { SOLANA_MAINNET_CAIP2 } from "@/lib/settlement-rails";

// Machine-readable x402 discovery manifest for Milypay.
// Served at https://milypay.xyz/.well-known/x402 via a rewrite in next.config.ts.
// Lets agents, gateways, and crawlers discover the full service catalogue, pricing,
// settlement asset, and network in one fetch, without scraping the HTML site.

export const dynamic = "force-static";

const ATTRIBUTION = "Milypay - the x402 service provider for Australia. A Milysec company.";

const MANIFEST = {
  x402Version: 2,
  name: "Milypay",
  description:
    "Milypay: pay-per-call Australian government and commercial data for AI agents over x402 on Solana and Base. Settles in AUD (AUDD, AUDM, dAUD) plus USDC/USDT on Solana, and USDC/AUDM on Base. No API keys, no signup. A Milysec company.",
  provider: { name: "Milysec", url: "https://milysec.com" },
  brand: "Milypay",
  homepage: "https://milypay.xyz",
  documentation: "https://milypay.xyz/agents.md",
  llms: "https://milypay.xyz/llms.txt",
  baseUrl: "https://api.milypay.xyz",
  catalog: { registry: "https://pay.sh", namespace: "milysec/*" },
  spec: "https://x402.org",
  payment: {
    scheme: "exact",
    network: SOLANA_MAINNET_CAIP2,
    facilitator: "https://facilitator.payai.network",
    payTo: "mi1ytDfgNFYgm54y4f3xzRQbfbyCz6TBmQcAL3brozA",
    // USDC/USDT first for pay.sh registry; AUD rails (AUDD, AUDM, dAUD) for Australian agents.
    assets: [
      {
        symbol: "USDC",
        name: "USD Coin",
        address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        decimals: 6,
      },
      {
        symbol: "USDT",
        name: "Tether USD",
        address: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
        decimals: 6,
      },
      {
        symbol: "AUDD",
        name: "Australian Digital Dollar",
        address: "AUDDttiEpCydTm7joUMbYddm72jAWXZnCpPZtDoxqBSw",
        decimals: 6,
      },
      {
        symbol: "AUDM",
        name: "Macropod AUDM",
        address: "CiYXBwHPrdNkMtxR8YEWKv78K6bQjFoEWhPQrZqEmubi",
        decimals: 6,
      },
      {
        symbol: "dAUD",
        name: "dAUD (New Money)",
        address: "F7FiKutfrMMXd8Zw5ysZsfx5v4aBHffWc4EhRZE8NHiF",
        decimals: 9,
      },
    ],
    // Back-compat single asset field (AUD-native default for docs).
    asset: {
      symbol: "AUDD",
      name: "Australian Digital Dollar",
      address: "AUDDttiEpCydTm7joUMbYddm72jAWXZnCpPZtDoxqBSw",
      decimals: 6,
    },
    currency: "AUD",
    // Additional x402 networks advertised in every 402 accepts[] alongside Solana.
    networks: [
      {
        scheme: "exact",
        network: "eip155:8453",
        name: "Base mainnet",
        facilitator: "https://facilitator.payai.network",
        payTo: "0xCf7a926337018317F782916e82CAC1139d0dc3B5",
        explorer: "https://basescan.org",
        assets: [
          {
            symbol: "USDC",
            name: "USD Coin",
            address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            decimals: 6,
            transferMethod: "eip3009",
            extra: { name: "USD Coin", version: "2" },
          },
          {
            symbol: "AUDM",
            name: "Macropod AUDM",
            address: "0xeDEd6ae915B129B67A4ad49901518F2736427063",
            decimals: 18,
            transferMethod: "permit2",
            extra: { name: "Macropod", version: "1", assetTransferMethod: "permit2" },
          },
        ],
      },
    ],
    // Second Solana rail (beta): confidential Helius Privacy Rings transfers on every paid endpoint.
    privateRail: {
      scheme: "private-exact",
      rail: "helius-rings",
      label: "beta",
      privacy: "confidential, not anonymous",
      ring: "default",
      programId: "ring1GaLCuJnkUMVkX2JeZLTTX17wKsV4fZmPVzXANW",
      assets: ["USDC", "AUDD"],
      endpoints: {
        rpcUrl: "https://api.milypay.xyz/ring/rpc",
        indexerUrl: "https://api.milypay.xyz/ring/indexer",
        proverUrl: "https://api.milypay.xyz/ring/prover",
      },
      binding: "milypay-ring:v1:<txSignature>",
      retryWindowSeconds: 600,
      docs: "https://milypay.xyz/docs/ring",
    },
  },
  endpoints: [
    { method: "GET", path: "/au-business/abn/{abn}", price: PRICE.businessAbn, description: "Australian business by ABN (entity name, status, type, ACN, GST, business names, location). Source: ABR." },
    { method: "GET", path: "/au-business/acn/{acn}", price: PRICE.businessAcn, description: "Australian business resolved from an ACN. Source: ABR." },
    { method: "GET", path: "/au-business/search?name={name}", price: PRICE.businessSearch, description: "ABN name search by business or entity name. Source: ABR." },
    { method: "GET", path: "/au-company", price: PRICE.free, description: "Free catalogue for Australian company and business-name data: routes, prices, data dates, licence." },
    { method: "GET", path: "/au-company/sample", price: PRICE.free, description: "Free sample responses for the company and business-name routes." },
    { method: "GET", path: "/au-company/acn/{acn}", price: PRICE.companyLookup, description: "Australian company by ACN: status, deregistration date, type, class, former names, business names held, change history. Invalid ACN 400s before payment." },
    { method: "GET", path: "/au-company/abn/{abn}", price: PRICE.companyLookup, description: "Australian company by ABN (same record as the ACN lookup). Invalid ABN 400s before payment." },
    { method: "GET", path: "/au-company/search?name={name}&status={status}", price: PRICE.companySearch, description: "Company name search across current and former names. status=all|registered|deregistered." },
    { method: "GET", path: "/au-company/deregistered?q={name}", price: PRICE.companySearch, description: "Deregistered companies by name, with deregistration dates." },
    { method: "GET", path: "/au-company/business-names/search?q={name}&status={status}", price: PRICE.companySearch, description: "Australian business-name search: status, registration and cancellation dates, previous state, holder ABN. status=all|registered|cancelled." },
    { method: "GET", path: "/au-business-names/{abn}", price: PRICE.companyLookup, description: "Every business name held by an ABN, with status and dates." },
    { method: "GET", path: "/au-company-extract/search?name={name}", price: PRICE.extractSearch, description: "TEST MODE: organisation name search. Returns NNIs." },
    { method: "GET", path: "/au-company-extract/company/{nni}", price: PRICE.extractDetails, description: "TEST MODE: company details + canPurchase flags." },
    { method: "GET", path: "/au-company-extract/business/{nni}", price: PRICE.extractDetails, description: "TEST MODE: business name details." },
    { method: "POST", path: "/au-company-extract/purchase", price: PRICE.extractCurrent, description: "TEST MODE: buy a company extract ({nni,kind,type}); 0.10 current / 0.20 historical. Returns extractId + buyer token. Extract content is dummy test data." },
    { method: "GET", path: "/au-company-report?acn={acn}", price: PRICE.companyReport, description: "Official Australian company extract (directors, office, share capital). Paid DSP only; not in free gov open data." },
    { method: "GET", path: "/au-address/validate?q={address}", price: PRICE.address, description: "Validate an Australian address against G-NAF. Returns canonical address, GNAF PID, geocode." },
    { method: "GET", path: "/au-address/search?q={query}", price: PRICE.address, description: "Ranked Australian address matches (autocomplete) from G-NAF." },
    { method: "GET", path: "/au-address/geocode?q={address}", price: PRICE.address, description: "Latitude and longitude for an Australian address from G-NAF." },
    { method: "GET", path: "/au-super/abn/{abn}", price: PRICE.superAbn, description: "Super fund lookup by ABN: fund name, status, type, complying status, USIs." },
    { method: "GET", path: "/au-weather?q={address}", price: PRICE.weather, description: "Current conditions and forecast for an Australian address." },
    { method: "GET", path: "/au-weather?lat={lat}&lng={lng}", price: PRICE.weather, description: "Current conditions and forecast for an Australian coordinate." },
    { method: "GET", path: "/au-postage?from={postcode}&to={postcode}&weight={kg}&length={cm}&width={cm}&height={cm}", price: PRICE.postage, description: "Domestic parcel rates and services between two postcodes." },
    { method: "GET", path: "/au-postage?country={code}&weight={kg}", price: PRICE.postage, description: "International parcel rates and services." },
    { method: "GET", path: "/au-bsb/{bsb}", price: PRICE.bsb, description: "BSB lookup: bank name, branch, address, state, postcode, and supported payment methods (paper/electronic/high-value). 17,000+ BSBs from AusPayNet." },
    { method: "GET", path: "/au-bsb/search?q={query}", price: PRICE.bsbSearch, description: "Search BSBs by bank name, branch name, or suburb." },
    { method: "GET", path: "/au-abs/dataflows?q={query}", price: PRICE.absDataflows, description: "Search ABS SDMX dataflow catalogue (CPI, labour, ERP, census, …). Source: ABS Data API." },
    { method: "GET", path: "/au-abs/dataflow/{id}", price: PRICE.absDataflow, description: "ABS dataflow structure/metadata by id (e.g. CPI, WPI, RT)." },
    { method: "GET", path: "/au-abs/data/{dataflow}?key={key}&startPeriod={period}", price: PRICE.absData, description: "Fetch ABS series observations (normalised JSON). Source: ABS Data API." },
    { method: "GET", path: "/au-abs/cpi?startPeriod={period}", price: PRICE.absCpi, description: "Headline All groups CPI index (Australia, quarterly) with latest/QoQ/YoY. Catalogue 6401.0." },
    { method: "GET", path: "/au-energy", price: PRICE.energy, description: "Australian energy products catalogue (NEM electricity; gas/water planned)." },
    { method: "GET", path: "/au-energy/nem", price: PRICE.energyNem, description: "Live AEMO NEM wholesale price + demand for all regions (NSW1/QLD1/SA1/TAS1/VIC1)." },
    { method: "GET", path: "/au-energy/nem/{region}", price: PRICE.energyNemRegion, description: "Live AEMO NEM snapshot for one region (NSW1 or NSW, etc)." },
    { method: "GET", path: "/au-energy/notices?limit=", price: PRICE.energyNotices, description: "Recent AEMO electricity market notices." },
    { method: "GET", path: "/domains", price: PRICE.domains, description: "Domain catalogue (x402 register proxy)." },
    { method: "GET", path: "/domains/check?name=", price: PRICE.domainsCheck, description: "Domain availability + registrar cost." },
    { method: "GET", path: "/domains/quote?name=&years=", price: PRICE.domainsQuote, description: "Domain agent checkout price (cost+markup)." },
    { method: "POST", path: "/domains/register", price: VARIABLE_PRICE, description: "Register domain after x402 payment for quote amount." },
    { method: "GET", path: "/au-plates", price: PRICE.plates, description: "Number plate checker catalogue: supported states, combination rules, prices." },
    { method: "GET", path: "/au-plates/check?combination={combination}&state={state}&vehicleType={vehicleType}", price: PRICE.platesCheck, description: "Personalised/custom number plate availability in one state from its official checker. state=VIC|WA live (NSW/QLD/SA/TAS/ACT/NT return 501 before payment). vehicleType=car|motorcycle|trailer. Invalid input 400s before payment; upstream failure 502 is not charged." },
    { method: "GET", path: "/au-plates/check?combination={combination}&state=ALL", price: PRICE.platesCheckAll, description: "Number plate availability across every state in one call (live states checked, the rest reported as unsupported)." },
    { method: "GET", path: "/au-rides", price: PRICE.rides, description: "Rides catalogue (quote only, no booking)." },
    { method: "GET", path: "/au-rides/quote?start_lat=&start_lng=&end_lat=&end_lng=", price: PRICE.ridesQuote, description: "Ride-hail price estimates between two points (quote only)." },
    { method: "GET", path: "/au-rides/eta?start_lat=&start_lng=", price: PRICE.ridesEta, description: "Ride-hail pickup time estimates (quote only)." },
    { method: "GET", path: "/au-rides/products?lat=&lng=", price: PRICE.ridesProducts, description: "Ride-hail products available at a location." },
    { method: "GET", path: "/au-phone?number={e164}", price: PRICE.phone, description: "Phone line intel: valid, type, carrier (not personal identity)." },
    { method: "GET", path: "/au-check", price: PRICE.check, description: "Verification-checks catalogue (postcode, reverse geo, names, sanctions, checksums)." },
    { method: "GET", path: "/au-check/postcode?postcode=", price: PRICE.checkPostcode, description: "Suburbs in a postcode." },
    { method: "GET", path: "/au-check/reverse?lat=&lng=", price: PRICE.checkReverse, description: "Reverse geocode nearest address." },
    { method: "GET", path: "/au-check/suburb?q=", price: PRICE.checkSuburb, description: "Suburb autocomplete." },
    { method: "GET", path: "/au-check/activity?q=", price: PRICE.checkActivity, description: "ANZSIC / business activity search." },
    { method: "GET", path: "/au-check/company-name?name=", price: PRICE.checkCompanyName, description: "Company name availability." },
    { method: "GET", path: "/au-check/business-name?name=", price: PRICE.checkBusinessName, description: "Business name availability." },
    { method: "GET", path: "/au-check/sanctions?name=", price: PRICE.checkSanctions, description: "Sanctions screening (11 lists)." },
    { method: "GET", path: "/au-check/director-id?id=", price: PRICE.checkDirectorId, description: "Director ID checksum (not a live registry lookup)." },
    { method: "GET", path: "/au-check/tfn?tfn=", price: PRICE.checkTfn, description: "TFN checksum (not a live register lookup)." },
    { method: "GET", path: "/au-check/email?email=", price: PRICE.checkEmail, description: "Email validation (format/MX/deliverability)." },
    { method: "GET", path: "/au-phone/{e164}", price: PRICE.phone, description: "Phone line intel by path (URL-encode +)." },
    { method: "GET", path: "/au-transit/regions", price: PRICE.transitRegions, description: "Australian public transport regions (live GTFS-RT + planned)." },
    { method: "GET", path: "/au-transit/{region}/vehicles", price: PRICE.transitLive, description: "Live vehicle positions (GTFS-RT). region=seq|sa|vic|nsw. Optional mode, routeId, limit." },
    { method: "GET", path: "/au-transit/{region}/trip-updates", price: PRICE.transitLive, description: "Live trip delays/ETAs (GTFS-RT). region=seq|sa|vic|nsw. Optional mode, routeId, stopId, limit." },
    { method: "GET", path: "/au-transit/{region}/alerts", price: PRICE.transitStatus, description: "Service alerts (GTFS-RT). region=seq|sa|vic|nsw. Optional mode, routeId, limit." },
    { method: "GET", path: "/au-transit/{region}/summary", price: PRICE.transitStatus, description: "Feed health counts + sample for a region. region=seq|sa|vic|nsw. Optional mode." },
  ],
  attribution: ATTRIBUTION,
};

export function GET() {
  return NextResponse.json(MANIFEST, {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "x-data-source": ATTRIBUTION,
    },
  });
}
