import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site";
import { siteAdvertisedRails } from "@/lib/settlement-rails";

export const metadata: Metadata = withSocial({
  title: "Pricing | Milypay",
  description:
    "Milypay pricing: every paid price is AUD inclusive of GST. Free throttled demo on milypay.xyz/api, pay-per-call x402 on api.milypay.xyz. Same human price on Solana and Base. No API keys, no monthly seat.",
  alternates: { canonical: "/pricing" },
});

const ROWS: { name: string; demo: string; paid: string; href: string }[] = [
  { name: "ABN / ACN lookup", demo: "Free (throttled)", paid: "0.002 / call (search 0.004)", href: "/abn-lookup-api" },
  { name: "Australian company and business-name data", demo: "Free (throttled)", paid: "0.002 / lookup, 0.004 / search", href: "/company-data-api" },
  { name: "Official company extract", demo: "Sandbox on apex", paid: "$12 / extract", href: "/docs#company-report" },
  { name: "Company extract (test mode)", demo: "Test data", paid: "0.005 lookup, 0.10–0.20 extract", href: "/docs#company-extract" },
  { name: "G-NAF address", demo: "Free (throttled)", paid: "0.004 / call", href: "/gnaf-address-api" },
  { name: "Super fund lookup", demo: "Free (throttled)", paid: "0.002 / call", href: "/docs#super" },
  { name: "Weather", demo: "Free (throttled)", paid: "0.001 / call", href: "/docs#weather" },
  { name: "Postage", demo: "Free (throttled)", paid: "0.002 / call", href: "/docs#postage" },
  { name: "BSB", demo: "Free (throttled)", paid: "0.002 / call (search 0.004)", href: "/bsb-api" },
  { name: "ABS CPI / series", demo: "Free (throttled)", paid: "0.002–0.005 / call", href: "/docs#abs" },
  { name: "Public transport", demo: "Free (throttled)", paid: "0.001–0.003 / call", href: "/docs#transit" },
  { name: "Energy (NEM)", demo: "Free (throttled)", paid: "0.001–0.002 / call", href: "/docs#energy" },
  { name: "Phone line intel", demo: "Free (throttled)", paid: "0.05 / call", href: "/docs#phone" },
  { name: "Verification checks", demo: "Free (throttled)", paid: "0.001–0.03 / call", href: "/docs#check" },
  { name: "Security interests & vehicle encumbrances (PPSR)", demo: "Free sample / sandbox", paid: "7.50 / search", href: "/docs#ppsr" },
  { name: "Number plates", demo: "Free (throttled)", paid: "0.001 catalogue, 0.01 / 0.05 check", href: "/docs#plates" },
  { name: "Rides (quote only)", demo: "Free (throttled)", paid: "0.005–0.01 / call", href: "/docs#rides" },
  { name: "Domains", demo: "Free (throttled)", paid: "from 0.01 / check", href: "/docs#domains" },
];


const BREAKDOWN: { label: string; body: string }[] = [
  {
    label: "Call price",
    body: "The amount on the 402 challenge — for example 0.002 for an ABN lookup, 0.004 for G-NAF address validate. That human amount is the same on every accepted asset. You pay it in AUDD, AUDM, dAUD, USDC or USDT on Solana, or in USDC or AUDM on Base mainnet (eip155:8453).",
  },
  {
    label: "Facilitator",
    body: "Settlement goes through the x402 facilitator. Network gas is sponsored: Solana challenges include the current fee payer (extra.feePayer, read from /supported), and Base AUDM can use EIP-2612 gas sponsoring for the Permit2 path. The facilitator may charge its own fee; that amount is set by the facilitator, not by Milypay, and is not configured in this codebase, so we do not quote a dollar figure here.",
  },
  {
    label: "Chain choice",
    body: "The wallet picks one entry from the 402 accepts list. Solana is the default agent path (AUDD, AUDM, dAUD, USDC, USDT). Base mainnet (eip155:8453) is live for USDC (EIP-3009) and AUDM (Permit2, 18 decimals). The call price does not change when you switch chain.",
  },
];

function PaidRailsNote() {
  const rails = siteAdvertisedRails();
  if (rails.length === 0) return null;
  return (
    <p className="mt-3 text-sm leading-relaxed text-muted">
      Every paid row above accepts the same assets on{" "}
      {rails.map((r, i) => (
        <span key={r.id}>
          {i > 0 ? (i === rails.length - 1 ? " and " : ", ") : null}
          <span className="text-fg">{r.label}</span> ({r.assets.join(", ")})
        </span>
      ))}
      .
    </p>
  );
}

export default function PricingPage() {
  return (
    <main id="main-content" className="flex-1">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Pricing</h1>
        <p className="mt-5 text-base leading-relaxed text-muted">
          No seats. No API keys. Demo host is free and throttled. Production agents pay per call on
          api.milypay.xyz via x402 (Solana or Base), MPP (?rail=mpp), or private payments
          transfers (beta, USDC/AUDD on Solana; see /docs/ring).
        </p>
        <div className="mt-10 overflow-x-auto">
          <table className="min-w-[32rem] w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border-brand font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                <th className="py-3 pr-4">Surface</th>
                <th className="py-3 pr-4">Demo</th>
                <th className="py-3">Paid (AUD incl. GST)</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.name} className="border-b border-border-brand/60">
                  <td className="py-3 pr-4">
                    <Link href={r.href} className="underline underline-offset-4">
                      {r.name}
                    </Link>
                  </td>
                  <td className="py-3 pr-4 text-muted">{r.demo}</td>
                  <td className="py-3 font-mono text-brand-green">{r.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaidRailsNote />

        <h2 className="font-display mt-14 text-2xl tracking-tight md:text-3xl">What you pay</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Figures below are taken from the live 402 challenge and the payment gate in this repo.
          Full catalogue prices are in{" "}
          <Link href="/docs" className="underline underline-offset-4">
            /docs
          </Link>
          .
        </p>
        <ol className="mt-8 space-y-6">
          {BREAKDOWN.map((item, i) => (
            <li key={item.label} className="border-b border-border-brand/60 pb-6 last:border-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {String(i + 1).padStart(2, "0")} · {item.label}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-fg">{item.body}</p>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-sm text-muted">
          Full catalogue:{" "}
          <Link href="/docs" className="underline underline-offset-4">
            /docs
          </Link>
          {" · "}
          <Link href="/terms" className="underline underline-offset-4">
            Terms
          </Link>
          {" · "}
          <Link href="/openapi.json" className="underline underline-offset-4">
            OpenAPI
          </Link>
          {" · "}
          <Link href="/changelog" className="underline underline-offset-4">
            Changelog
          </Link>
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
