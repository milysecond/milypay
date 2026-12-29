import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site";
import CodeBlock from "@/components/CodeBlock";

export const metadata: Metadata = withSocial({
  title: "Docs | Milypay",
  description:
    "Milypay API documentation: Australian business, company and business-name data, address, super fund, weather, BSB, ABS statistics, and x402 payment on Solana and Base.",
  alternates: { canonical: "/docs" },
});

const NAV = [
  { id: "overview", label: "Overview" },
  { id: "payments", label: "Payments (x402)" },
  { id: "business", label: "Business identity" },
  { id: "company", label: "Company & business names" },
  { id: "company-report", label: "Company extract" },
  { id: "company-extract", label: "Company extract (test)" },
  { id: "address", label: "Address" },
  { id: "super", label: "Super funds" },
  { id: "weather", label: "Weather" },
  { id: "postage", label: "Postage" },
  { id: "abs", label: "ABS statistics" },
  { id: "transit", label: "Public transport" },
  { id: "energy", label: "Energy (NEM)" },
  { id: "phone", label: "Phone lookup" },
  { id: "bsb", label: "BSB" },
  { id: "check", label: "Verification checks" },
  { id: "plates", label: "Number plates" },
  { id: "rides", label: "Rides (quote only)" },
  { id: "domains", label: "Domains" },
  { id: "markets", label: "Coming soon" },
  { id: "data", label: "Data & attribution" },
];

type Endpoint = { path: string; desc: string; example: string; response: string };
type Section = { id: string; title: string; namespace: string; source: string; blurb: string; endpoints: Endpoint[] };

const SECTIONS: Section[] = [
  {
    id: "business",
    title: "Business identity",
    namespace: "milysec/au-business",
    source: "Australian business register",
    blurb: "Look up Australian businesses by ABN, ACN, or name.",
    endpoints: [
      {
        path: "GET /au-business/abn/{abn}",
        desc: "Entity name, status, type, ACN, GST, business names, and location for an 11-digit ABN.",
        example: "curl https://api.milypay.xyz/au-business/abn/55695484756",
        response: `{
  "abn": "55695484756",
  "abnStatus": "Active",
  "acn": "695484756",
  "entityName": "MILYSEC PTY LTD",
  "entityType": "Australian Private Company",
  "businessNames": [],
  "gstRegistered": false,
  "state": "VIC",
  "postcode": "3000"
}`,
      },
      {
        path: "GET /au-business/acn/{acn}",
        desc: "Same entity record, resolved from a 9-digit ACN.",
        example: "curl https://api.milypay.xyz/au-business/acn/695484756",
        response: `{ "abn": "55695484756", "entityName": "MILYSEC PTY LTD", "...": "..." }`,
      },
      {
        path: "GET /au-business/search?name={name}",
        desc: "Matching ABNs for a business or entity name. Optional maxResults (default 10).",
        example: 'curl "https://api.milypay.xyz/au-business/search?name=milysec"',
        response: `{
  "matches": [
    { "abn": "55695484756", "name": "MILYSEC PTY LTD", "nameType": "Entity Name",
      "abnStatus": "Active", "state": "VIC", "postcode": "3000", "score": 99 }
  ],
  "attribution": "Australian Business Register (ABR) … CC BY 3.0 AU"
}`,
      },
      {
        path: "GET /au-business/business-names?name={name}",
        desc: "Registered business names only. Free sample on the demo host. Paid access is coming soon. Optional maxResults (default 10).",
        example: 'curl "https://milypay.xyz/api/au-business/business-names?name=milysec"',
        response: `{
  "query": "milysec",
  "count": 0,
  "matches": [],
  "attribution": "Australian Business Register (ABR) … CC BY 3.0 AU"
}`,
      },
    ],
  },
    {
    id: "company",
    title: "Australian company and business-name data",
    namespace: "milysec/au-company",
    source: "Australian company and business-name data",
    blurb:
      "Lookup by ACN or ABN ($0.002), search current and former names, deregistered companies, and business names ($0.004). Free catalogue at GET /au-company and sample shapes at GET /au-company/sample. CLI: npx milypay company <acn|abn|name>, npx milypay deregistered <name>, npx milypay business-names [registered|cancelled] <abn|name>. MCP tools: lookup_company, lookup_company_abn, search_company, search_deregistered_companies, search_business_names, business_names_by_abn. Licence and reuse: /terms#data-licences.",
    endpoints: [
      {
        path: "GET /au-company/acn/{acn}",
        desc: "Company by ACN ($0.002): status, type, class, registration and deregistration dates, former names, business names held, change history.",
        example: "curl https://api.milypay.xyz/au-company/acn/695484756",
        response: `{
  "acn": "695484756",
  "abn": "55695484756",
  "name": "Milysec Pty Ltd",
  "status": "Registered",
  "type": "Australian proprietary company",
  "class": "Limited by shares",
  "registrationDate": "2026-02-19",
  "deregistrationDate": null,
  "formerNames": [],
  "businessNames": []
}`,
      },
      {
        path: "GET /au-company/abn/{abn}",
        desc: "The same company record, resolved from an 11-digit ABN ($0.002).",
        example: "curl https://api.milypay.xyz/au-company/abn/55695484756",
        response: `{ "acn": "695484756", "abn": "55695484756", "name": "Milysec Pty Ltd", "status": "Registered" }`,
      },
      {
        path: "GET /au-company/search?name={name}&status={all|registered|deregistered}",
        desc: "Company name search across current and former names ($0.004).",
        example: 'curl "https://api.milypay.xyz/au-company/search?name=milysec"',
        response: `{
  "matches": [
    { "acn": "695484756", "name": "Milysec Pty Ltd",
      "status": "Registered", "formerName": false }
  ],
  "attribution": "Australian Securities and Investments Commission (ASIC) … CC BY 3.0 AU"
}`,
      },
      {
        path: "GET /au-company/acn/{acn}/status",
        desc: "Whether the company is deregistered, with the ASIC status code and deregistration date. Free sample. Paid access is coming soon.",
        example: "curl https://milypay.xyz/api/au-company/acn/695484756/status",
        response: `{
  "acn": "695484756",
  "name": "Milysec Pty Ltd",
  "status": "Registered",
  "statusCode": "REGD",
  "deregistered": false,
  "deregistrationDate": null,
  "attribution": "Australian Securities and Investments Commission (ASIC) … CC BY 3.0 AU"
}`,
      },
      {
        path: "GET /au-company/acn/{acn}/history",
        desc: "Current and former names from the ASIC company dataset, with registration and deregistration dates. Free sample. Paid access is coming soon.",
        example: "curl https://milypay.xyz/api/au-company/acn/695484756/history",
        response: `{
  "acn": "695484756",
  "name": "Milysec Pty Ltd",
  "events": [
    { "name": "Milysec Pty Ltd", "current": true, "status": "Registered", "statusCode": "REGD" }
  ],
  "attribution": "Australian Securities and Investments Commission (ASIC) … CC BY 3.0 AU"
}`,
      },
      {
        path: "GET /au-company/deregistered?q={name}",
        desc: "Deregistered companies by name, with deregistration dates ($0.004). CLI: milypay deregistered.",
        example: 'curl "https://api.milypay.xyz/au-company/deregistered?q=milysec"',
        response: `{ "query": "milysec", "matches": [ { "acn": "…", "name": "…", "status": "Deregistered", "deregistrationDate": "2020-01-15" } ] }`,
      },
      {
        path: "GET /au-company/business-names/search?q={name}&status={all|registered|cancelled}",
        desc: "Business-name search ($0.004): status, registration and cancellation dates, holder ABN. CLI: milypay business-names.",
        example: 'curl "https://api.milypay.xyz/au-company/business-names/search?q=milysec"',
        response: `{ "query": "milysec", "matches": [ { "name": "…", "abn": "55695484756", "status": "Registered" } ] }`,
      },
      {
        path: "GET /au-business-names/{abn}",
        desc: "Every business name held by an ABN ($0.002), with status and dates.",
        example: "curl https://api.milypay.xyz/au-business-names/55695484756",
        response: `{ "abn": "55695484756", "businessNames": [ { "name": "…", "status": "Registered" } ] }`,
      },
      {
        path: "GET /au-company",
        desc: "Free catalogue: routes, prices, fields, data dates, and licence pointer.",
        example: "curl https://api.milypay.xyz/au-company",
        response: `{ "free": true, "routes": [ { "path": "/au-company/acn/{acn}", "price": "0.002" } ] }`,
      },
      {
        path: "GET /au-company/sample",
        desc: "Free sample responses for fixed records, so agents can see the exact shape before paying.",
        example: "curl https://api.milypay.xyz/au-company/sample",
        response: `{ "free": true, "note": "Fixed sample records.", "samples": { "GET /au-company/acn/004028077": { "acn": "004028077" } } }`,
      },
    ],
  },
  {
    id: "company-report",
    title: "Australian company extract",
    namespace: "milysec/au-company-report",
    source: "Official company extract (DSP)",
    blurb:
      "Official company extract PDF (directors, officeholders, share capital, registered office). Free government open data does not include officeholders. The website demo is a watermarked sandbox. api.milypay.xyz charges 12 AUD inclusive of GST per live extract.",
    endpoints: [
      {
        path: "GET /au-company-report?acn={acn}&type=current|historical",
        desc: "Order an official Australian company extract by ACN. Returns JSON metadata + pdfBase64. Live host always charged $12; website demos use sandbox.",
        example: 'curl "https://api.milypay.xyz/au-company-report?acn=695484756&type=current"',
        response: `{
  "acn": "695484756",
  "type": "current",
  "requestId": 30679,
  "status": "finished",
  "environment": "live",
  "demo": false,
  "pdfBase64": "JVBERi0xLjcK...",
  "pdfBytes": 48210,
  "attribution": "Source: official company extract ordered via DSP"
}`,
      },
      {
        path: "POST /au-company-report",
        desc: "Same as GET with JSON body { \"acn\": \"695484756\", \"type\": \"current\" }.",
        example:
          `curl -X POST https://api.milypay.xyz/au-company-report -H 'content-type: application/json' -d '{"acn":"695484756","type":"current"}'`,
        response: `{ "acn": "695484756", "status": "finished", "pdfBase64": "..." }`,
      },
    ],
  },
  {
    id: "company-extract",
    title: "Company extracts (test mode)",
    namespace: "au-company-extract",
    source: "Company extract supplier (test environment)",
    blurb:
      "TEST MODE. Search and details reflect the company register, but extract contents are dummy test data (e.g. SAMPLE ORGANISATION NAME). Flow: search by name, read details, buy an extract via x402 (returns an extract ID and a buyer token), poll status, then download JSON or PDF with the token. Test prices: $0.005 lookups, $0.10 current / $0.20 current+historical extracts. Production pricing will exceed the supplier's A$12 / A$23 cost.",
    endpoints: [
      {
        path: "GET /au-company-extract/search?name={name}",
        desc: "Organisation name search (companies and business names). Search is by name only. Use NNINumber in later calls.",
        example: 'curl "https://api.milypay.xyz/au-company-extract/search?name=milysec"',
        response: `{
  "query": "milysec",
  "companyResults": [
    { "Name": "MILYSEC PTY LTD", "NNINumber": "695484756", "Status": "Registered" }
  ],
  "businessResults": [],
  "environment": "UAT",
  "testMode": true
}`,
      },
      {
        path: "GET /au-company-extract/company/{nni}",
        desc: "Company details plus canPurchaseCurrent / canPurchaseHistorical. NNI is the ACN for companies. /business/{nni} for business names.",
        example: 'curl "https://api.milypay.xyz/au-company-extract/company/695484756"',
        response: `{
  "kind": "company",
  "nni": "695484756",
  "canPurchaseCurrent": true,
  "canPurchaseHistorical": true,
  "details": { "Name": "MILYSEC PTY LTD", "Status": "Registered", "OrgNumberHeading": "ACN" },
  "environment": "UAT"
}`,
      },
      {
        path: "POST /au-company-extract/purchase",
        desc: "Buy an extract (always x402-paid). Body { nni, kind: company|business, type: current|historical }. Returns the extract ID and a 30-day buyer token. Payment settles only if the upstream purchase succeeds.",
        example:
          `curl -X POST https://api.milypay.xyz/au-company-extract/purchase -H 'content-type: application/json' -d '{"nni":"695484756","kind":"company","type":"current"}'`,
        response: `{
  "extractId": "000000001",
  "token": "eyJ4IjoiOTcxMjgi...",
  "statusUrl": "/au-company-extract/status/000000001?token=...",
  "downloadUrl": "/au-company-extract/extract/000000001?token=...",
  "pdfUrl": "/au-company-extract/extract/000000001?token=...&format=pdf",
  "environment": "UAT"
}`,
      },
      {
        path: "GET /au-company-extract/status/{extractId}?token={token}",
        desc: "Extract status (Complete, Pending, Error, Unknown). Free with the buyer token; poll every 5-10s.",
        example: 'curl "https://api.milypay.xyz/au-company-extract/status/000000001?token=$TOKEN"',
        response: `{ "extractId": "000000001", "status": "Complete", "complete": true }`,
      },
      {
        path: "GET /au-company-extract/extract/{extractId}?token={token}&pdf=1",
        desc: "Download the extract: data + fullData JSON, plus pdfBase64 with pdf=1. Use format=pdf to stream application/pdf. Token also accepted as X-Extract-Token.",
        example: 'curl -o extract.pdf "https://api.milypay.xyz/au-company-extract/extract/000000001?token=$TOKEN&format=pdf"',
        response: `{
  "extractId": "000000001",
  "extractType": "CurrentCompany",
  "data": { "BusinessDetails": [ ... ] },
  "fullData": { "CompanyDetailsGroup": { ... }, "CompanyOfficers": [ ... ] },
  "pdfBase64": "JVBERi0xLjcK...",
  "environment": "UAT",
  "testMode": true
}`,
      },
    ],
  },
  {
    id: "address",
    title: "Address",
    namespace: "milysec/au-address",
    source: "G-NAF (Geoscape Australia)",
    blurb: "Validate, search, and geocode any Australian address from the 16.9M-record G-NAF.",
    endpoints: [
      {
        path: "GET /au-address/validate?q={address}",
        desc: "Best canonical match for a freeform address, with GNAF PID and geocode.",
        example: 'curl "https://api.milypay.xyz/au-address/validate?q=1 bligh st sydney"',
        response: `{
  "valid": true,
  "match": {
    "address": "1 Bligh Street, Sydney NSW 2000",
    "gnafPid": "GANSW717886958",
    "locality": "Sydney", "state": "NSW", "postcode": "2000",
    "lat": -33.86486428, "lng": 151.2105094
  }
}`,
      },
      {
        path: "GET /au-address/search?q={address}",
        desc: "Ranked address matches for autocomplete. Optional limit (default 8).",
        example: 'curl "https://api.milypay.xyz/au-address/search?q=120 collins st melbourne"',
        response: `{ "count": 1, "results": [ { "address": "120 Collins Street, Melbourne VIC 3000", "...": "..." } ] }`,
      },
      {
        path: "GET /au-address/geocode?q={address}",
        desc: "Latitude and longitude for the best-matching address.",
        example: 'curl "https://api.milypay.xyz/au-address/geocode?q=200 adelaide st brisbane"',
        response: `{ "found": true, "lat": -27.46831, "lng": 153.02356,
  "address": "200 Adelaide Street, Brisbane City QLD 4000", "gnafPid": "GAQLD..." }`,
      },
    ],
  },
  {
    id: "super",
    title: "Super funds",
    namespace: "milysec/au-super",
    source: "Australian super fund register",
    blurb: "Verify any Australian superannuation fund by ABN.",
    endpoints: [
      {
        path: "GET /au-super/abn/{abn}",
        desc: "Fund name, status, type, complying status, and USIs/products.",
        example: "curl https://api.milypay.xyz/au-super/abn/65714394898",
        response: `{
  "abn": "65714394898",
  "abnStatus": "Active",
  "fundName": "The Trustee for AUSTRALIANSUPER",
  "fundType": "APRA Regulated Public Offer Fund",
  "complyingStatus": "APRA Registered",
  "state": "VIC", "postcode": "3000",
  "products": [ { "usi": "STA0100AU", "productName": "AustralianSuper", "contributionsRestricted": false } ]
}`,
      },
    ],
  },
  {
    id: "weather",
    title: "Weather",
    namespace: "milysec/au-weather",
    source: "Australian weather model",
    blurb: "Current conditions and forecast for any Australian address or coordinate.",
    endpoints: [
      {
        path: "GET /au-weather?q={address}  ·  ?lat={lat}&lng={lng}",
        desc: "Geocodes the address (via G-NAF) then returns current conditions and a daily forecast. Optional days (default 7).",
        example: 'curl "https://api.milypay.xyz/au-weather?q=120 collins st melbourne&days=3"',
        response: `{
  "location": { "address": "120 Collins Street, Melbourne VIC 3000", "lat": -37.81, "lng": 144.97 },
  "current": { "temperature": 15.4, "apparentTemperature": 13.9, "humidity": 78,
    "windSpeed": 15, "weather": "Mainly clear" },
  "daily": [ { "date": "2026-06-02", "tempMax": 16, "tempMin": 11, "weather": "Drizzle" } ]
}`,
      },
    ],
  },
  {
    id: "postage",
    title: "Postage",
    namespace: "milysec/au-postage",
    source: "Australian parcel rates",
    blurb: "Parcel rates and service options between postcodes, domestic or international.",
    endpoints: [
      {
        path: "GET /au-postage?from={pc}&to={pc}&weight={kg}",
        desc: "Domestic parcel services and prices. Optional length/width/height in cm.",
        example: 'curl "https://api.milypay.xyz/au-postage?from=3000&to=2000&weight=2"',
        response: `{
  "from": "3000", "to": "2000",
  "services": [
    { "code": "AUS_PARCEL_REGULAR", "name": "Parcel Post", "price": 19.30 },
    { "code": "AUS_PARCEL_EXPRESS", "name": "Express Post", "price": 23.80 }
  ]
}`,
      },
      {
        path: "GET /au-postage?country={cc}&weight={kg}",
        desc: "International parcel services for a 2-letter country code.",
        example: 'curl "https://api.milypay.xyz/au-postage?country=US&weight=1"',
        response: `{ "country": "US", "services": [ { "code": "...", "name": "...", "price": 0 } ] }`,
      },
    ],
  },
  {
    id: "abs",
    title: "ABS statistics",
    namespace: "milysec/au-abs",
    source: "Australian Bureau of Statistics (Data API / SDMX)",
    blurb:
      "Official ABS statistics via the SDMX Data API — 1,200+ dataflows including CPI, wages, population, census, and retail. No upstream API key. Attribution: ABS CC BY 4.0. ABS data temporarily unavailable: the ABS has taken its website and Data API offline and expects them back from 9am 4 January 2027 AEDT. Until then these endpoints return the last successful response marked \"stale\": true when one is cached, otherwise HTTP 503 with a Retry-After header.",
    endpoints: [
      {
        path: "GET /au-abs/dataflows?q={query}",
        desc: "Search or list ABS SDMX dataflows. Optional limit (default 50).",
        example: 'curl "https://api.milypay.xyz/au-abs/dataflows?q=CPI&limit=5"',
        response: `{
  "count": 4, "total": 4,
  "dataflows": [
    { "id": "CPI", "name": "Consumer Price Index (CPI)", "agency": "ABS", "version": "2.0.0" }
  ]
}`,
      },
      {
        path: "GET /au-abs/dataflow/{id}",
        desc: "Dataflow structure and metadata for an id such as CPI, WPI, or RT.",
        example: "curl https://api.milypay.xyz/au-abs/dataflow/CPI",
        response: `{ "dataflow": "CPI", "agency": "ABS", "raw": { "...": "SDMX structure" } }`,
      },
      {
        path: "GET /au-abs/data/{dataflow}?key={key}&startPeriod={period}",
        desc: "Fetch series observations, normalised to JSON. Prefer a series key and startPeriod.",
        example:
          'curl "https://api.milypay.xyz/au-abs/data/CPI?key=1.10001.10.50.Q&startPeriod=2020"',
        response: `{
  "dataflow": "CPI", "name": "Consumer Price Index (CPI)", "seriesCount": 1,
  "series": [{
    "key": "0:0:0:0:0",
    "observations": [{ "period": "2026-Q2", "value": 102.31 }]
  }]
}`,
      },
      {
        path: "GET /au-abs/cpi?startPeriod={period}",
        desc: "Headline All groups CPI (Australia, quarterly) with latest index, QoQ and YoY % change. Catalogue 6401.0.",
        example: 'curl "https://api.milypay.xyz/au-abs/cpi?startPeriod=2015"',
        response: `{
  "indicator": "CPI",
  "latest": { "period": "2026-Q2", "value": 102.31 },
  "changeQoQPercent": 0.6,
  "changeYoYPercent": 3.94
}`,
      },
    ],
  },

  {
    id: "transit",
    title: "Public transport",
    namespace: "milysec/au-transit",
    source: "GTFS-Realtime (Translink SEQ, Adelaide Metro, Transport Victoria, Transport for NSW)",
    blurb:
      "Live vehicles, trip delays/ETAs, and service alerts (GTFS-RT). Regions: `seq` (QLD Translink), `sa` (Adelaide Metro), `vic` (metro/tram/bus/vline), `nsw` (buses/sydneytrains/metro/nswtrains/ferries/lightrail).",
    endpoints: [
      {
        path: "GET /au-transit/regions",
        desc: "Live and planned Australian transit regions.",
        example: "curl https://api.milypay.xyz/au-transit/regions",
        response: `{ "live": [{ "id": "seq", "name": "South East Queensland", "operator": "Translink" }] }`,
      },
      {
        path: "GET /au-transit/{region}/vehicles?mode=&limit=&routeId=",
        desc: "Live vehicle positions. region=seq|sa|vic|nsw.",
        example: 'curl "https://api.milypay.xyz/au-transit/seq/vehicles?limit=10"',
        response: `{ "count": 10, "vehicles": [{ "routeId": "589-4838", "lat": -27.72, "lon": 153.08 }] }`,
      },
      {
        path: "GET /au-transit/{region}/trip-updates",
        desc: "Delays and stop ETAs for active trips.",
        example: 'curl "https://api.milypay.xyz/au-transit/sa/trip-updates?limit=10"',
        response: `{ "tripUpdates": [{ "routeId": "...", "stopTimeUpdates": [{ "arrivalDelaySec": 120 }] }] }`,
      },
      {
        path: "GET /au-transit/{region}/alerts",
        desc: "Service alerts and disruptions.",
        example: "curl https://api.milypay.xyz/au-transit/seq/alerts",
        response: `{ "alerts": [{ "header": "...", "description": "..." }] }`,
      },
      {
        path: "GET /au-transit/{region}/summary",
        desc: "Counts of vehicles, trip updates, and alerts plus a sample.",
        example: "curl https://api.milypay.xyz/au-transit/seq/summary",
        response: `{ "vehicles": 1455, "tripUpdates": 800, "alerts": 12 }`,
      },
    ],
  },


  {
    id: "energy",
    title: "Energy (NEM)",
    namespace: "milysec/au-energy",
    source: "AEMO NEM ELEC_NEM_SUMMARY (no API key)",
    blurb:
      "Live National Electricity Market wholesale spot prices ($/MWh), demand, generation, FCAS and interconnectors for NSW1, QLD1, SA1, TAS1, VIC1. Not retail tariffs. Gas and water planned.",
    endpoints: [
      {
        path: "GET /au-energy",
        desc: "Energy products catalogue.",
        example: "curl https://api.milypay.xyz/au-energy",
        response: `{ "products": [{ "id": "nem", "regions": ["NSW1","VIC1"] }] }`,
      },
      {
        path: "GET /au-energy/nem",
        desc: "All NEM regions live snapshot.",
        example: "curl https://api.milypay.xyz/au-energy/nem",
        response: `{ "regions": [{ "regionId": "NSW1", "priceAudPerMwh": 50.84, "totalDemandMw": 10113 }] }`,
      },
      {
        path: "GET /au-energy/nem/{region}",
        desc: "One region. Accepts NSW1 or NSW, VIC1 or VIC, etc.",
        example: 'curl "https://api.milypay.xyz/au-energy/nem/VIC"',
        response: `{ "regionId": "VIC1", "priceAudPerMwh": 141.37, "fcas": { "raiseReg": 0.42 } }`,
      },
      {
        path: "GET /au-energy/notices",
        desc: "Recent AEMO market notices.",
        example: "curl https://api.milypay.xyz/au-energy/notices",
        response: `{ "notices": [{ "type": "NON-CONFORMANCE", "reference": "..." }] }`,
      },
    ],
  },


  {
    id: "phone",
    title: "Phone line lookup",
    namespace: "milysec/au-phone",
    source: "Line intelligence",
    blurb:
      "Validity, country, line type (mobile/landline/voip), and carrier. Not personal identity or caller name — that tier needs permitted-use attestation and is intentionally out of scope for anonymous x402 wallets.",
    endpoints: [
      {
        path: "GET /au-phone?number={e164}",
        desc: "Line intel. AU 04… accepted. URL-encode + as %2B.",
        example: 'curl "https://api.milypay.xyz/au-phone?number=%2B61412345678"',
        response: `{ "valid": true, "e164": "+61412345678", "countryCode": "AU", "lineType": "mobile", "carrierName": "Example Carrier", "note": "Line intelligence only…" }`,
      },
      {
        path: "GET /au-phone/{e164}",
        desc: "Same via path segment.",
        example: 'curl "https://api.milypay.xyz/au-phone/%2B61412345678"',
        response: `{ "valid": true, "lineType": "mobile", "carrierName": "…" }`,
      },
    ],
  },

  {
    id: "bsb",
    title: "BSB lookup",
    namespace: "milysec/au-bsb",
    source: "Australian BSB directory",
    blurb: "Validate a BSB ($0.002) or search by bank or branch name ($0.004). Bank name, branch, address, and payment methods.",
    endpoints: [
      {
        path: "GET /au-bsb/{bsb}",
        desc: "Lookup a BSB number.",
        example: "curl https://api.milypay.xyz/au-bsb/013-006",
        response: `{ "bsb": "013-006", "bank": "ANZ", "branch": "…", "payments": { "electronic": true } }`,
      },
      {
        path: "GET /au-bsb/search?q={q}",
        desc: "Search BSBs by bank or branch text.",
        example: 'curl "https://api.milypay.xyz/au-bsb/search?q=collins"',
        response: `{ "matches": [ { "bsb": "013-006", "bank": "ANZ" } ] }`,
      },
    ],
  },
  {
    id: "check",
    title: "Verification checks",
    namespace: "milysec/au-check",
    source: "Australian verification utilities",
    blurb:
      "Postcode and suburb lookup, reverse geocode, name checks, sanctions screening, and checksum tools. TFN and director ID are checksums only — not a live register lookup. Catalogue $0.001; other calls $0.005–$0.03.",
    endpoints: [
      {
        path: "GET /au-check",
        desc: "Catalogue of check routes and prices ($0.001).",
        example: "curl https://api.milypay.xyz/au-check",
        response: `{ "routes": [ { "path": "/au-check/postcode", "price": "0.01" } ] }`,
      },
      {
        path: "GET /au-check/postcode?postcode={postcode}",
        desc: "Suburbs in a postcode ($0.01).",
        example: 'curl "https://api.milypay.xyz/au-check/postcode?postcode=3000"',
        response: `{ "postcode": "3000", "suburbs": ["MELBOURNE"] }`,
      },
      {
        path: "GET /au-check/sanctions?name={name}",
        desc: "Sanctions screening ($0.03).",
        example: 'curl "https://api.milypay.xyz/au-check/sanctions?name=example"',
        response: `{ "name": "example", "hits": [] }`,
      },
    ],
  },
  {
    id: "plates",
    title: "Number plates",
    namespace: "milysec/au-plates",
    source: "Personalised plate availability",
    blurb:
      "Check whether a personalised combination is available in supported states (currently VIC and WA). Catalogue $0.001; one state $0.01; all states $0.05.",
    endpoints: [
      {
        path: "GET /au-plates",
        desc: "Catalogue of states, rules, and prices ($0.001).",
        example: "curl https://api.milypay.xyz/au-plates",
        response: `{ "states": ["VIC", "WA"], "prices": { "single": "0.01", "all": "0.05" } }`,
      },
      {
        path: "GET /au-plates/check?combination={combination}&state={STATE}",
        desc: "Availability for one state ($0.01) or state=ALL ($0.05).",
        example: 'curl "https://api.milypay.xyz/au-plates/check?combination=MILYSEC&state=VIC"',
        response: `{ "combination": "MILYSEC", "state": "VIC", "available": true }`,
      },
    ],
  },
  {
    id: "ppsr",
    title: "Security interests & vehicle encumbrances (PPSR)",
    namespace: "milysec/au-ppsr",
    source: "Australian personal property security-interest searches",
    blurb:
      "Search Australian personal property security interests and vehicle encumbrances by organisation grantor (ACN, ABN, ARBN, ARSN), serial number (17-character VIN, chassis, boat HIN, aircraft), or 15-digit registration number, with PDF search certificates. Individual grantor searches are not offered. Free catalogue and fictional sample.",
    endpoints: [
      {
        path: "GET /au-ppsr",
        desc: "Free catalogue of search types, validation rules, and prices.",
        example: "curl https://milypay.xyz/api/au-ppsr",
        response: `{ "service": "au-ppsr", "priceAud": "7.50", "endpoints": ["organisation", "serial", "registration"] }`,
      },
      {
        path: "GET /au-ppsr/sample",
        desc: "Free fictional example responses (sample: true) showing the exact JSON shapes.",
        example: "curl https://milypay.xyz/api/au-ppsr/sample",
        response: `{ "sample": true, "organisation": { "registrations": [] }, "serial": { "encumbered": false } }`,
      },
      {
        path: "GET|POST /au-ppsr/organisation?acn={acn}",
        desc: "Organisation grantor search by ACN, ABN, ARBN or ARSN ($7.50). Invalid numbers return 400 before payment.",
        example: 'curl "https://api.milypay.xyz/au-ppsr/organisation?acn=004028077"',
        response: `{ "searchId": "…", "status": "completed", "registrations": [], "certificates": [] }`,
      },
      {
        path: "GET|POST /au-ppsr/serial?vin={vin}",
        desc: "Serial-number search by 17-character VIN, or ?serial=&type=chassis|hin|aircraft ($7.50).",
        example: 'curl "https://api.milypay.xyz/au-ppsr/serial?vin=6FPAAAJG307K12345"',
        response: `{ "searchId": "…", "status": "completed", "encumbered": false, "registrations": [] }`,
      },
      {
        path: "GET|POST /au-ppsr/registration?number={15-digit-number}",
        desc: "Look up a single security-interest registration by 15-digit number ($7.50).",
        example: 'curl "https://api.milypay.xyz/au-ppsr/registration?number=202401010001234"',
        response: `{ "searchId": "…", "status": "completed", "registration": { "number": "202401010001234" } }`,
      },
      {
        path: "GET /au-ppsr/searches/{id}?token={token}",
        desc: "Poll a 202 pending search or download PDF certificates at /au-ppsr/searches/{id}/certificates/{cert}?token={token} (free with buyer token).",
        example: 'curl "https://api.milypay.xyz/au-ppsr/searches/srch_123?token=…"',
        response: `{ "searchId": "srch_123", "status": "completed", "certificates": [{ "url": "/au-ppsr/searches/srch_123/certificates/…" }] }`,
      },
    ],
  },
  {
    id: "rides",
    title: "Rides (quote only)",
    namespace: "milysec/au-rides",
    source: "Ride-hail estimates",
    blurb: "Price estimates, pickup ETAs, and products between lat/lng points. No booking — quotes only. Catalogue $0.001; products $0.005; quote and ETA $0.01.",
    endpoints: [
      {
        path: "GET /au-rides/quote",
        desc: "Price estimates between two points ($0.01).",
        example: 'curl "https://api.milypay.xyz/au-rides/quote?start_lat=-37.81&start_lng=144.96&end_lat=-37.82&end_lng=144.97"',
        response: `{ "quotes": [ { "product": "…", "estimate": "…" } ] }`,
      },
      {
        path: "GET /au-rides/eta",
        desc: "Pickup ETAs ($0.01).",
        example: 'curl "https://api.milypay.xyz/au-rides/eta?start_lat=-37.81&start_lng=144.96"',
        response: `{ "etas": [ { "product": "…", "seconds": 180 } ] }`,
      },
      {
        path: "GET /au-rides/products",
        desc: "Products at a point ($0.005).",
        example: 'curl "https://api.milypay.xyz/au-rides/products?lat=-37.81&lng=144.96"',
        response: `{ "products": [ { "id": "…", "name": "…" } ] }`,
      },
    ],
  },
  {
    id: "domains",
    title: "Domains",
    namespace: "milysec/domains",
    source: "Domain check, quote, and register",
    blurb: "Check availability ($0.01), quote, and register a DNS name with x402. The agent pays; we register. Catalogue $0.001.",
    endpoints: [
      {
        path: "GET /domains/check?name={name}",
        desc: "Availability check ($0.01).",
        example: 'curl "https://api.milypay.xyz/domains/check?name=example.com.au"',
        response: `{ "name": "example.com.au", "available": true }`,
      },
    ],
  },
  {
    id: "markets",
    title: "Coming soon",
    namespace: "milysec",
    source: "Roadmap",
    blurb: "More Australian data, including market data, is coming soon.",
    endpoints: [],
  },
];


function H({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="font-display scroll-mt-24 text-2xl tracking-tight md:text-3xl">
      {children}
    </h2>
  );
}

export default function DocsPage() {
  return (
    <main className="flex-1">
      <SiteHeader />

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:grid md:grid-cols-[180px_1fr] md:gap-12">
        {/* sidebar */}
        <aside className="mb-10 md:mb-0">
          <nav className="md:sticky md:top-24 flex flex-wrap gap-x-4 gap-y-2 text-sm md:flex-col md:gap-2">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`} className="text-muted transition hover:text-fg">
                {n.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* content */}
        <div className="min-w-0 space-y-16">
          <section className="space-y-4">
            <p className="section-label">Documentation</p>
            <H id="overview">Milypay API</H>
            <p className="leading-relaxed text-muted">
              Pay-per-call Australian data for AI agents, settled on the x402 rail
              on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base mainnet (USDC, AUDM). Business
              identity, Australian company and business-name data, address, super funds, weather,
              postage, BSB, ABS statistics, public transport, verification checks, and number plates.
              Responses are JSON. No API keys.
            </p>
            <div className="card p-5 text-sm">
              <p>
                <span className="text-muted">Base URL</span>{" "}
                <code className="text-fg">https://api.milypay.xyz</code>
              </p>
              <p className="mt-2">
                <span className="text-muted">Namespace</span> <code className="text-fg">milysec/*</code>
              </p>
              <p className="mt-2 text-muted">
                Agent guide: <Link href="/agents.md" className="text-brand-green hover:underline">/agents.md</Link>{" "}
                · Try it: <Link href="/demo" className="text-brand-green hover:underline">/demo</Link>
              </p>
              <p className="mt-2 text-muted">
                CLI: <code className="text-fg">npx milypay company 695484756</code>
                {" · "}
                <code className="text-fg">npx milypay deregistered Milysec</code>
                {" · "}
                <code className="text-fg">npx milypay business-names 55695484756</code>
                {" · "}
                MCP: <code className="text-fg">npx milypay mcp</code>
              </p>
            </div>
          </section>

          {/* Payments */}
          <section className="space-y-4">
            <H id="payments">Payments (x402)</H>
            <p className="leading-relaxed text-muted">
              The API host charges per call over the{" "}
              <a href="https://x402.org" target="_blank" rel="noopener noreferrer" className="text-brand-green hover:underline">x402</a>{" "}
              protocol. Each 402 lists Solana assets (AUDD,
              AUDM, dAUD, USDC, USDT) and Base mainnet <code className="text-fg">eip155:8453</code>{" "}
              assets (USDC, AUDM). An unpaid request returns <code className="text-fg">402</code> with a
              base64 <code className="text-fg">PAYMENT-REQUIRED</code> challenge (price, asset,
              network, pay-to). An x402-aware client pays and retries with a{" "}
              <code className="text-fg">PAYMENT-SIGNATURE</code> header; the data returns in the
              same round-trip.
            </p>
            <p className="leading-relaxed text-muted">
              The same endpoints on the website host{" "}
              <code className="text-fg">https://milypay.xyz/api/...</code> and the{" "}
              <Link href="/demo" className="text-brand-green hover:underline">live demo</Link> are
              free and per-IP rate limited, so you can try every service without paying. To run
              the real paid round-trip with a Solana wallet, see{" "}
              <Link href="/pay" className="text-brand-green hover:underline">/pay</Link>.
            </p>
            <CodeBlock
              code={`# Paid (agents): returns 402, then pay + retry
curl https://api.milypay.xyz/au-business/abn/55695484756

# Free (try it): same data, no payment
curl https://milypay.xyz/api/au-business/abn/55695484756`}
            />
          </section>

          {/* Services */}
          {SECTIONS.map((s) => (
            <section key={s.id} className="space-y-5">
              <div className="space-y-2">
                <H id={s.id}>{s.title}</H>
                <p className="text-sm">
                  <code className="text-brand-purple">{s.namespace}</code>
                  <span className="text-muted"> · {s.source}</span>
                </p>
                <p className="leading-relaxed text-muted">{s.blurb}</p>
              </div>
              {s.endpoints.map((e) => (
                <div key={e.path} className="card min-w-0 overflow-hidden p-4 sm:p-5 md:p-6">
                  <code className="block break-all text-[13px] leading-snug text-brand-green sm:text-sm">
                    {e.path}
                  </code>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{e.desc}</p>
                  <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
                    <div className="min-w-0">
                      <CodeBlock label="Request" code={e.example} />
                    </div>
                    <div className="min-w-0">
                      <CodeBlock label="Response" code={e.response} />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          ))}

          {/* Data & attribution */}
          <section className="space-y-4">
            <H id="data">Data & attribution</H>
            <ul className="space-y-2 text-sm leading-relaxed text-muted">
              <li>Business identity and super fund lookup use official Australian registers.</li>
              <li>
                Australian company and business-name data: licence and reuse terms are on{" "}
                <Link href="/terms#data-licences" className="text-brand-green hover:underline">
                  /terms#data-licences
                </Link>
                . Official company extracts (directors / officeholders) are at{" "}
                <code className="text-fg">/au-company-report</code> ($12 live).
              </li>
              <li>Address: Incorporates G-NAF &copy; Geoscape Australia, open G-NAF licence. Per-call lookups only.</li>
              <li>Weather: Open-Meteo.com (CC BY 4.0).</li>
              <li>
                Statistics: Australian Bureau of Statistics Data API (SDMX),{" "}
                <a
                  href="https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-green hover:underline"
                >
                  ABS Data API
                </a>
                . Licensed under Creative Commons Attribution 4.0 International.
              </li>
            </ul>
            <p className="text-sm text-muted">
              Rate limits apply on the free host (per IP). Government data is provided as-is; verify
              against primary sources where required.
            </p>
          </section>
        </div>
      </div>

      <SiteFooter />
    </main>
  );
}
