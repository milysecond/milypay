import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";
import { SiteHeader, SiteFooter } from "@/components/site";
import PayClient from "./PayClient";

export const metadata: Metadata = withSocial({
  title: "Pay with wallet | Milypay",
  description:
    "Connect a Solana wallet and pay a live x402 call (this demo uses AUDD on Solana) to hit a Milypay endpoint, end to end. The paid API also accepts other Solana assets and USDC or AUDM on Base.",
  alternates: { canonical: "/pay" },
  robots: { index: false },
});

export default function PayPage() {
  return (
    <main className="flex-1">
      <SiteHeader />

      <section className="relative overflow-hidden border-b border-border-brand">
        <div className="hero-glow absolute inset-0 -z-10" />
        <div className="grid-lines absolute inset-0 -z-10" />
        <div className="mx-auto max-w-2xl px-6 pb-10 pt-20">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-green">
            Pay with wallet
          </p>
          <h1 className="font-display mt-4 text-4xl leading-[1.08] tracking-tight md:text-5xl">
            Pay per call, on chain.
          </h1>
          <p className="mt-5 leading-relaxed text-muted">
            Connect a Solana wallet and run the real x402 round-trip: the request returns a 402,
            this demo pays in AUDD on Solana via the PayAI facilitator, and the data comes back in
            the same call. This is the live paid API, not a simulation. The same API also accepts
            AUDM, dAUD, USDC and USDT on Solana, and USDC or AUDM on Base mainnet (eip155:8453).
          </p>
        </div>
      </section>

      <div className="pt-10">
        <PayClient />
      </div>

      <SiteFooter />
    </main>
  );
}
