import type { Metadata, Viewport } from "next";
import { Inter, Bricolage_Grotesque } from "next/font/google";
import Script from "next/script";
import { PRICE } from "@/lib/prices";
import "./globals.css";

/** Dedicated GA4 web stream for milypay.xyz (MILYSEC account). */
const GA_MEASUREMENT_ID = "G-356WE6KS4T";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8F7" },
    { media: "(prefers-color-scheme: dark)", color: "#070a08" },
  ],
  colorScheme: "dark light",
};

const SERVICE_OFFERS: { name: string; price: string; description: string }[] = [
  { name: "Australian business identity (ABN/ACN lookup)", price: PRICE.businessAbn, description: "ABN and ACN lookup and name search from the Australian Business Register." },
  { name: "Australian company and business-name data", price: PRICE.companyLookup, description: "Lookup by ACN or ABN, search current and former names, find deregistered companies, and search business names. Lookups 0.002, searches 0.004." },
  { name: "Australian address validation and geocoding", price: PRICE.address, description: "Validate, search, and geocode any Australian address from G-NAF (16.9M addresses)." },
  { name: "Super fund lookup", price: PRICE.superAbn, description: "Verify any Australian super fund by ABN: name, status, type, and USIs." },
  { name: "Australian weather forecast", price: PRICE.weather, description: "Current conditions and forecast for any Australian address or coordinate." },
  { name: "Postage rates", price: PRICE.postage, description: "Parcel rates and service options between postcodes, domestic or international." },
  { name: "BSB lookup", price: PRICE.bsb, description: "BSB lookup: bank, branch, address and payment methods for 17,000+ BSBs (AusPayNet)." },
  { name: "ABS statistics", price: PRICE.absDataflows, description: "Australian Bureau of Statistics dataflows, series and headline CPI (ABS Data API)." },
  { name: "AEMO NEM electricity", price: PRICE.energyNem, description: "Live wholesale electricity price and demand for NSW1, QLD1, SA1, TAS1 and VIC1 (AEMO)." },
  { name: "Australian public transport (GTFS-Realtime)", price: PRICE.transitLive, description: "Live vehicle positions, trip updates, alerts and feed summaries for SEQ, Adelaide, Victoria and NSW." },
  { name: "Rideshare quotes", price: PRICE.ridesQuote, description: "Ride-hail price and pickup-time estimates between Australian coordinates (quote only, no booking)." },
];

const ORG_JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://milypay.xyz/#organization",
      name: "Milypay",
      url: "https://milypay.xyz",
      logo: "https://milypay.xyz/icon.png",
      description:
        "Milypay is the x402 service provider for the Australian market, giving AI agents pay-per-call access to Australian data settled in AUD stablecoins. A Milysec company.",
      parentOrganization: { "@type": "Organization", name: "Milysec", url: "https://milysec.com" },
      sameAs: [
        "https://milysec.com",
        "https://x.com/1milysec",
        "https://www.linkedin.com/company/milysec/",
        "https://github.com/milysecond/milypay",
        "https://www.npmjs.com/package/milypay",
      ],
    },
    {
      "@type": "WebSite",
      "@id": "https://milypay.xyz/#website",
      url: "https://milypay.xyz",
      name: "Milypay",
      description:
        "Agentic payments and Australian data on the x402 protocol, settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM). No API keys, no signup.",
      publisher: { "@id": "https://milypay.xyz/#organization" },
      inLanguage: "en-AU",
    },
    {
      "@type": "Service",
      "@id": "https://milypay.xyz/#service",
      name: "Milypay agentic data and payments",
      serviceType: "x402 pay-per-call API access for AI agents",
      provider: { "@id": "https://milypay.xyz/#organization" },
      areaServed: { "@type": "Country", name: "Australia" },
      audience: { "@type": "Audience", audienceType: "AI agents and autonomous software" },
      description:
        "Pay-per-call access to Australian government and commercial data for AI agents over the x402 protocol, settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM), discoverable on Pay.sh. No API keys, no accounts.",
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Milypay Australian data services",
        itemListElement: SERVICE_OFFERS.map((s) => ({
          "@type": "Offer",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: s.price,
            priceCurrency: "AUD",
            unitText: "per API call",
          },
          itemOffered: { "@type": "Service", name: s.name, description: s.description },
        })),
      },
    },
  ],
};

// Body / UI — Inter
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

// Headings — Bricolage Grotesque (shared with milysec.com)
const bricolage = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://milypay.xyz"),
  alternates: {
    canonical: "/",
    types: {
      "text/markdown": [
        { url: "/agents.md", title: "Milypay for Agents (agents.md)" },
        { url: "/llms.txt", title: "Milypay (llms.txt)" },
        { url: "/llms-full.txt", title: "Milypay full reference (llms-full.txt)" },
      ],
    },
  },
  title: {
    default: "Milypay - Agent payments & Australian data on x402",
    template: "%s",
  },
  description:
    "Milypay is the x402 service provider for the Australian market. AI agents get pay-per-call access to Australian data - business, company, address, super, weather, postage - settled on Solana (AUDD, AUDM, dAUD, USDC, USDT) and Base (USDC, AUDM). No API keys, no signup. A Milysec company.",
  keywords: [
    "x402",
    "agent payments",
    "agentic payments",
    "AI agents",
    "AI agent payments",
    "Model Context Protocol",
    "MCP",
    "autonomous agents",
    "LLM tools",
    "pay per call API",
    "Australian data API",
    "ABN lookup API",
    "Australia",
    "AUD",
    "AUDD",
    "pay.sh",
    "Milysec",
    "Milypay",
    "Solana",
    "stablecoin",
  ],
  openGraph: {
    title: "Milypay - Agent payments & Australian data on x402",
    description:
      "Pay-per-call Australian data and AUD-settled micropayments for AI agents, on the x402 rail. A Milysec company.",
    url: "https://milypay.xyz",
    siteName: "Milypay",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Milypay - Agent payments & Australian data on x402",
    description:
      "Pay-per-call Australian data and AUD-settled micropayments for AI agents, on the x402 rail.",
    creator: "@1milysec",
    site: "@1milysec",
  },
  verification: {
    google: "AXY9Pei5H-GIw4Vyn1CV_OQPBxl0X0rwSIAAmqaVzHo",
  },
};

const THEME_INIT = `(function(){try{var t=localStorage.getItem("milypay-theme");var d=t!=="light";var r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("light",!d);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#070a08":"#F7F8F7");}catch(e){document.documentElement.classList.add("dark");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-AU"
      className={`${inter.variable} ${bricolage.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-fg font-sans">
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <Script id="ga4" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`}
        </Script>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSONLD) }}
        />
        {children}
        {/* Simple Analytics: privacy-first, cookieless page views (milypay.xyz). */}
        <Script src="https://scripts.simpleanalyticscdn.com/latest.js" strategy="afterInteractive" />
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://queue.simpleanalyticscdn.com/noscript.gif"
            alt=""
            referrerPolicy="no-referrer-when-downgrade"
          />
        </noscript>
      </body>
    </html>
  );
}
