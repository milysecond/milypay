// USD to AUD rate from the Reserve Bank of Australia daily exchange-rate table.
// F11.1 quotes A$1 = USD (foreign currency per one Australian dollar).
// GST valuation needs the inverse: AUD received per 1 USD.

import { audScale, divRound, formatDecimal, parseDecimal, zero } from "./gst-money.ts";

const RBA_F11_URL = "https://www.rba.gov.au/statistics/tables/csv/f11.1-data.csv";
const TTL_MS = 6 * 60 * 60 * 1000;

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

export interface FxQuote {
  /** AUD per 1 unit of the source asset. */
  audPerUnit: string;
  source: string;
  /** Calendar date the published rate applies to, YYYY-MM-DD. */
  asOf: string;
}

let cache: { at: number; quote: FxQuote } | null = null;

export function resetFxCacheForTests(): void {
  cache = null;
}

export function rbaDateToIso(d: string): string | null {
  const m = d.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) return null;
  const month = MONTHS[m[2]!.toLowerCase()];
  if (!month) return null;
  return `${m[3]}-${month}-${m[1]}`;
}

/** Latest A$1=USD observation, inverted to AUD per 1 USD. */
export function usdAudFromRbaF11(csv: string): FxQuote | null {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let usdCol = 1;
  for (const line of lines) {
    if (!line.startsWith("Title,")) continue;
    const cols = line.split(",");
    const idx = cols.findIndex((col) => col.trim() === "A$1=USD");
    if (idx > 0) usdCol = idx;
  }

  let last: { date: string; usdPerAud: string } | null = null;
  for (const line of lines) {
    const match = line.match(/^(\d{2}-[A-Za-z]{3}-\d{4}),/);
    if (!match) continue;
    const cols = line.split(",");
    const raw = cols[usdCol]?.trim() ?? "";
    if (!/^\d+(\.\d+)?$/.test(raw)) continue;
    last = { date: match[1]!, usdPerAud: raw };
  }
  if (!last) return null;
  const asOf = rbaDateToIso(last.date);
  if (!asOf) return null;
  const usdPerAud = parseDecimal(last.usdPerAud);
  if (usdPerAud <= zero()) return null;
  const scale = audScale();
  const audPerUsd = divRound(scale * scale, usdPerAud);
  return {
    audPerUnit: formatDecimal(audPerUsd),
    source: "RBA F11.1 FXRUSD",
    asOf,
  };
}

export async function fetchUsdAudQuote(fetchImpl: typeof fetch = fetch): Promise<FxQuote | null> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.quote;
  try {
    const res = await fetchImpl(RBA_F11_URL, { signal: AbortSignal.timeout(4_000) });
    if (!res.ok) return cache?.quote ?? null;
    const quote = usdAudFromRbaF11(await res.text());
    if (!quote) return cache?.quote ?? null;
    cache = { at: now, quote };
    return quote;
  } catch {
    return cache?.quote ?? null;
  }
}
