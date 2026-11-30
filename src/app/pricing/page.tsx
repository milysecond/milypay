import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site";

export const metadata: Metadata = withSocial({
  title: "Pricing | Milypay",
  description:
    "Milypay pricing. Every paid price is AUD inclusive of GST. Free throttled demo on milypay.xyz/api, pay-per-call x402 on api.milypay.xyz.",
  alternates: { canonical: "/pricing" },
});

const ROWS: { name: string; demo: string; paid: string; href: string }[] = [
  { name: "ABN / ACN lookup", demo: "Free (throttled)", paid: "0.002 AUD incl. GST", href: "/abn-lookup-api" },
  { name: "ASIC company search", demo: "Free (throttled)", paid: "0.002 AUD incl. GST", href: "/asic-company-api" },
  { name: "Business name search", demo: "Free sample", paid: "Coming soon", href: "/docs#business" },
  { name: "Deregistered status", demo: "Free sample", paid: "Coming soon", href: "/docs#company" },
  { name: "Company change history", demo: "Free sample", paid: "Coming soon", href: "/docs#company" },
  { name: "G-NAF address", demo: "Free (throttled)", paid: "0.002 AUD incl. GST", href: "/gnaf-address-api" },
  { name: "BSB", demo: "Free (throttled)", paid: "0.002 AUD incl. GST", href: "/bsb-api" },
  { name: "ABS CPI / series", demo: "Free (throttled)", paid: "0.002–0.005 AUD incl. GST", href: "/docs#abs" },
  { name: "Phone line intel", demo: "Free (throttled)", paid: "0.05 AUD incl. GST", href: "/docs#phone" },
  { name: "ASIC extract", demo: "Sandbox on apex", paid: "12 AUD incl. GST", href: "/docs#company-report" },
];

export default function PricingPage() {
  return (
    <main id="main-content" className="flex-1">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Pricing</h1>
        <p className="mt-5 text-base leading-relaxed text-muted">
          No seats. No API keys. The demo host is free and throttled. Production agents pay per call
          on api.milypay.xyz. Every paid price on this page is AUD inclusive of GST.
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
