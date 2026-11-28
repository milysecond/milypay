import type { Metadata } from "next";
import { withSocial } from "@/lib/seo";

export const metadata: Metadata = withSocial({
  title: "Usage dashboard | Milypay",
  description: "Live Milypay usage: x402 calls, settlement and npm installs.",
  alternates: { canonical: "/dashboard" },
  robots: { index: false, follow: true },
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
