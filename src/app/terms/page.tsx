import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site";
import { ABR_ATTRIBUTION, ASIC_ATTRIBUTION } from "@/lib/attribution";

export const metadata: Metadata = withSocial({
  title: "Terms | Milypay",
  description:
    "Milypay terms: prices are AUD inclusive of GST, with attribution for ASIC and Australian Business Register open data.",
  alternates: { canonical: "/terms" },
});

export default function TermsPage() {
  return (
    <main id="main-content" className="flex-1">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Terms</h1>
        <p className="mt-5 text-base leading-relaxed text-muted">
          Milypay is operated by Milysec Pty Ltd. These terms state how prices are shown and the
          government-data credits that API responses repeat.
        </p>

        <h2 className="mt-10 text-xl font-semibold tracking-tight">Prices</h2>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Paid API prices are Australian dollars inclusive of GST. The amount in an x402 payment
          challenge is that GST-inclusive AUD price.
        </p>

        <h2 className="mt-10 text-xl font-semibold tracking-tight">
          Australian Securities and Investments Commission
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Company lookup, deregistered status, and name history use the ASIC Company Dataset
          published on{" "}
          <a
            href="https://data.gov.au/data/dataset/asic-companies"
            className="underline underline-offset-4"
            target="_blank"
            rel="noopener noreferrer"
          >
            data.gov.au
          </a>
          . The dataset is licensed under{" "}
          <a
            href="https://creativecommons.org/licenses/by/3.0/au/"
            className="underline underline-offset-4"
            target="_blank"
            rel="noopener noreferrer"
          >
            Creative Commons Attribution 3.0 Australia
          </a>
          .
        </p>
        <p className="mt-4 text-base leading-relaxed text-muted">{ASIC_ATTRIBUTION}</p>

        <h2 className="mt-10 text-xl font-semibold tracking-tight">Australian Business Register</h2>
        <p className="mt-4 text-base leading-relaxed text-muted">
          ABN, ACN, and business-name results use the Australian Business Register via{" "}
          <a
            href="https://abr.business.gov.au"
            className="underline underline-offset-4"
            target="_blank"
            rel="noopener noreferrer"
          >
            ABN Lookup
          </a>
          . That data is licensed under Creative Commons Attribution 3.0 Australia.
        </p>
        <p className="mt-4 text-base leading-relaxed text-muted">{ABR_ATTRIBUTION}</p>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Do not present these results as if the Commonwealth, ASIC, or the Australian Business
          Register endorses Milypay.
        </p>

        <h2 className="mt-10 text-xl font-semibold tracking-tight">Company-data samples</h2>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Business-name search, deregistered-company status, and company change history are free
          samples on the demo host. Paid access is coming soon.
        </p>

        <p className="mt-12 text-sm text-muted">
          <Link href="/contact" className="underline underline-offset-4">
            Contact
          </Link>
          {" · "}
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy
          </Link>
          {" · "}
          <Link href="/pricing" className="underline underline-offset-4">
            Pricing
          </Link>
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
