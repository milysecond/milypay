import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";

export const metadata: Metadata = withSocial({
  title: "Fund an agent wallet | Milypay",
  description: "Top up a Solana agent wallet with USDC via MoneyGram Ramps, then pay Milypay x402 calls in AUD stablecoins or USDC.",
  alternates: { canonical: "/fund" },
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
