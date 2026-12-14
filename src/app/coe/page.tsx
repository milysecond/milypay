import type { Metadata } from "next";
import { TillClient } from "./TillClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Scan and pay",
  description: "Scan, pay in Australian stablecoin, done.",
  robots: { index: false, follow: false },
};

export default function CoePage() {
  return (
    <TillClient
      enabled={process.env.TILL_ENABLED === "true"}
      venueDefault={(process.env.TILL_VENUE_ID || "coe").trim() || "coe"}
    />
  );
}
