import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site";
import CodeBlock from "@/components/CodeBlock";
import { OG_IMAGE, TWITTER_IMAGE, X_HANDLE } from "@/lib/seo";

const TITLE = "Australian Property Due-Diligence API for AI Agents | Milypay";
const DESCRIPTION =
  "Keyless Australian property due-diligence API for AI agents, conveyancing tools, and proptech builders. Address validation, Australian company and business-name data, ABN, BSB, and sanctions checks in one x402 call settled in AUDD on Solana.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/proptech" },
  openGraph: {
    type: "website",
    url: "https://milypay.xyz/proptech",
    siteName: "Milypay",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    site: X_HANDLE,
    title: TITLE,
    description: DESCRIPTION,
    images: [TWITTER_IMAGE],
  },
};

const LIVE_CHECKS = [
  {
    name: "Australian address validation",
    param: "address",
    detail: "Canonical street address, address identifier, components, and geocode.",
    solo: "/au-address/validate",
  },
  {
    name: "Australian company and business-name data",
    param: "acn | abn | company",
    detail: "Company status, type, registration dates, former names, and associated business names.",
    solo: "/au-company",
  },
  {
    name: "ABN checks",
    param: "abn",
    detail: "Entity name, active status, entity type, GST registration, and location.",
    solo: "/au-business/abn/{abn}",
  },
  {
    name: "BSB verification",
    param: "bsb",
    detail: "Verify trust-account and settlement bank branch details before funds move.",
    solo: "/au-bsb/{bsb}",
  },
  {
    name: "Sanctions screening",
    param: "entity",
    detail: "Screen counterparty or entity names across international and domestic sanctions lists.",
    solo: "/au-check/sanctions",
  },
];

const CURL_DEMO = `# Free demo host (no wallet or API key required)
curl "https://milypay.xyz/api/au-property/due-diligence?address=1+Bligh+St+Sydney+NSW+2000&abn=49004028077&bsb=012002&entity=BHP+Group+Limited"`;

const CURL_PAID = `# Paid production host (HTTP 402 -> settle A$0.04 in AUDD on Solana -> data)
curl "https://api.milypay.xyz/au-property/due-diligence?address=1+Bligh+St+Sydney+NSW+2000&abn=49004028077&bsb=012002&entity=BHP+Group+Limited"`;

const MCP_SNIPPET = `# Hosted MCP (Streamable HTTP, free demo host)
curl -fsS https://milypay.xyz/api/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "au_property_due_diligence",
      "arguments": {
        "address": "1 Bligh St Sydney NSW 2000",
        "abn": "49004028077",
        "bsb": "012002",
        "entity": "BHP Group Limited"
      }
    }
  }'`;

const CLI_SNIPPET = `# Run the zero-dependency AI-agent demo script (Node 20+)
node examples/proptech-due-diligence-demo.mjs

# Or run individual checks via the Milypay CLI
npx milypay services
MILYPAY_PRIVATE_KEY=<solana-key> npx milypay --api abn 49004028077`;

const SAMPLE_RESPONSE = `{
  "brand": "Milypay",
  "service": "au-property-due-diligence",
  "timestamp": "2026-12-19T00:00:00.000Z",
  "query": {
    "address": "1 Bligh St Sydney NSW 2000",
    "abn": "49004028077",
    "acn": null,
    "company": null,
    "bsb": "012002",
    "entity": "BHP Group Limited"
  },
  "checks_run": ["address", "abn", "company", "bsb", "sanctions"],
  "summary": {
    "requested": 5,
    "ok": 5,
    "not_found": 0,
    "errors": 0,
    "skipped": 0,
    "all_ok": true
  },
  "address": { "status": "ok", "http_status": 200, "data": { "...": "..." } },
  "abn": { "status": "ok", "http_status": 200, "data": { "...": "..." } },
  "company": { "status": "ok", "http_status": 200, "data": { "...": "..." } },
  "bsb": { "status": "ok", "http_status": 200, "data": { "...": "..." } },
  "sanctions": { "status": "ok", "http_status": 200, "data": { "...": "..." } },
  "coming_soon": ["title_searches"]
}`;

export default function ProptechPage() {
  return (
    <main className="min-h-screen bg-bg text-fg">
      <SiteHeader />
      <article id="main-content" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brand-green">
          Proptech · x402 · Solana AUDD
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Keyless Australian property due-diligence API for AI agents
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
          Run Australian address validation, Australian company and business-name data, ABN checks,
          BSB verification, and sanctions screening in a single HTTP request. Built for AI agents,
          conveyancing tools, and proptech builders — pay per call via x402 in AUDD on Solana with
          no accounts, no API keys, and no monthly minimums.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {/* API routes are not App Router pages; a plain anchor is the right control. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/api/au-property/due-diligence?address=1+Bligh+St+Sydney+NSW+2000&abn=49004028077&bsb=012002&entity=BHP+Group+Limited"
            className="btn-mono-solid"
          >
            Try free demo
          </a>
          <Link href="/demo" className="btn-mono">
            Interactive demo
          </Link>
          <Link href="/docs" className="btn-mono">
            Full API docs
          </Link>
        </div>

        <dl className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="lab-panel p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              Endpoint
            </dt>
            <dd className="mt-1 font-mono text-xs text-fg">GET /au-property/due-diligence</dd>
          </div>
          <div className="lab-panel p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              Paid price
            </dt>
            <dd className="mt-1 text-sm text-fg">A$0.04 / call · x402 (AUDD on Solana)</dd>
          </div>
          <div className="lab-panel p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              MCP tool
            </dt>
            <dd className="mt-1 font-mono text-xs text-fg">au_property_due_diligence</dd>
          </div>
        </dl>

        <section className="mt-14">
          <h2 className="text-xl font-semibold tracking-tight">Live today in one call</h2>
          <p className="mt-2 text-sm text-muted">
            Supply any combination of query parameters. Unrequested checks are cleanly marked{" "}
            <code className="font-mono text-xs text-fg">skipped</code>, so an agent only runs what
            it needs.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {LIVE_CHECKS.map((item) => (
              <div key={item.name} className="lab-panel p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-fg">{item.name}</h3>
                  <code className="font-mono text-[11px] text-brand-green">{item.param}</code>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{item.detail}</p>
                <p className="mt-2 font-mono text-[11px] text-muted">Standalone: {item.solo}</p>
              </div>
            ))}
            <div className="lab-panel border-dashed p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-fg">Australian title searches</h3>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-brand-green">
                  Coming soon
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Australian title searches (coming soon) will join the same keyless pay-per-call
                due-diligence flow.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-14 space-y-6">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Quickstart</h2>
            <p className="mt-2 text-sm text-muted">
              Test on the free throttled demo host first, then point at{" "}
              <code className="font-mono text-xs text-fg">https://api.milypay.xyz</code> to settle
              per call in AUDD (or AUDM, dAUD, USDC, USDT) on Solana or Base.
            </p>
          </div>
          <CodeBlock label="curl — Free demo" code={CURL_DEMO} />
          <CodeBlock label="curl — Paid x402 (AUDD on Solana)" code={CURL_PAID} />
          <CodeBlock label="Hosted MCP — /api/mcp" code={MCP_SNIPPET} />
          <CodeBlock label="Demo script & CLI" code={CLI_SNIPPET} />
        </section>

        <section className="mt-14">
          <h2 className="text-xl font-semibold tracking-tight">Sample response</h2>
          <div className="mt-4">
            <CodeBlock label="JSON" code={SAMPLE_RESPONSE} />
          </div>
        </section>

        <section className="mt-12 border-t border-border-brand pt-8 text-sm text-muted">
          <p>
            <Link href="/demo" className="underline underline-offset-4">
              Live demo
            </Link>
            {" · "}
            <Link href="/stables" className="underline underline-offset-4">
              AUD stablecoins
            </Link>
            {" · "}
            <Link href="/pricing" className="underline underline-offset-4">
              Pricing
            </Link>
            {" · "}
            <Link href="/agents.md" className="underline underline-offset-4">
              agents.md
            </Link>
            {" · "}
            <Link href="/openapi.json" className="underline underline-offset-4">
              OpenAPI
            </Link>
          </p>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>
              <Link href="/gnaf-address-api" className="underline underline-offset-4">
                Australian address validation API
              </Link>
            </li>
            <li>
              <Link href="/company-data-api" className="underline underline-offset-4">
                Australian company and business-name API
              </Link>
            </li>
            <li>
              <Link href="/abn-lookup-api" className="underline underline-offset-4">
                ABN lookup API
              </Link>
            </li>
            <li>
              <Link href="/bsb-api" className="underline underline-offset-4">
                BSB lookup API
              </Link>
            </li>
          </ul>
        </section>
      </article>
      <SiteFooter />
    </main>
  );
}
