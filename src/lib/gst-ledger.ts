// Per-call GST ledger for settled x402 payments.
// GST is recognised when settlement succeeds (the on-chain transfer), valued in AUD.
// AUD-pegged stables (AUDD, AUDM, dAUD) are taken at par. USD-pegged stables
// (USDC, USDT, and the same pegs on other networks) are converted with an FX quote.
// Storage is the Turso database named by TURSO_LEDGER_URL, else TURSO_DATABASE_URL.
// A failed write is logged and does not fail the paid response: the chain transfer
// has already happened.

import { fetchUsdAudQuote, type FxQuote } from "./fx-aud.ts";
import { divRound, eleven, formatDecimal, parseDecimal, audScale, zero } from "./gst-money.ts";
import { tursoQuery } from "./turso.ts";

export type FxStatus = "par" | "quoted" | "pending";
export type AssetFxClass = "aud" | "usd" | "unknown";

const AUD_PEGGED = new Set(["AUDD", "AUDM", "DAUD"]);
const USD_PEGGED = new Set(["USDC", "USDT", "USDC.E", "PATHUSD"]);

export interface AudValuation {
  audPegged: boolean;
  fxStatus: FxStatus;
  fxRate: string | null;
  fxSource: string | null;
  fxAsOf: string | null;
  audAmountInclusive: string | null;
  gstComponent: string | null;
  audUnits: string | null;
  gstUnits: string | null;
}

export function assetFxClass(symbol: string): AssetFxClass {
  const s = symbol.trim().toUpperCase();
  if (AUD_PEGGED.has(s)) return "aud";
  if (USD_PEGGED.has(s)) return "usd";
  return "unknown";
}

export function gstInclusiveDescription(description: string): string {
  if (/incl\.?\s*gst/i.test(description)) return description;
  const suffix = " (AUD incl. GST)";
  const max = 500;
  if (description.length + suffix.length <= max) return description + suffix;
  return description.slice(0, max - suffix.length) + suffix;
}

/** Value one settled payment. `sourceAmount` is the human token amount paid. */
export function valuePayment(args: {
  symbol: string;
  sourceAmount: string;
  fx?: FxQuote | null;
}): AudValuation {
  const kind = assetFxClass(args.symbol);
  const sourceUnits = parseDecimal(args.sourceAmount);
  if (kind === "aud") {
    const gst = divRound(sourceUnits, eleven());
    return {
      audPegged: true,
      fxStatus: "par",
      fxRate: "1",
      fxSource: "par",
      fxAsOf: null,
      audAmountInclusive: formatDecimal(sourceUnits),
      gstComponent: formatDecimal(gst),
      audUnits: sourceUnits.toString(),
      gstUnits: gst.toString(),
    };
  }
  if (kind === "usd" && args.fx?.audPerUnit) {
    const rate = parseDecimal(args.fx.audPerUnit);
    const aud = divRound(sourceUnits * rate, audScale());
    const gst = divRound(aud, eleven());
    return {
      audPegged: false,
      fxStatus: "quoted",
      fxRate: formatDecimal(rate),
      fxSource: args.fx.source,
      fxAsOf: args.fx.asOf,
      audAmountInclusive: formatDecimal(aud),
      gstComponent: formatDecimal(gst),
      audUnits: aud.toString(),
      gstUnits: gst.toString(),
    };
  }
  return {
    audPegged: false,
    fxStatus: "pending",
    fxRate: null,
    fxSource: null,
    fxAsOf: null,
    audAmountInclusive: null,
    gstComponent: null,
    audUnits: null,
    gstUnits: null,
  };
}

export interface GstLedgerRow {
  txHash: string;
  payer: string;
  settledAt: string;
  network: string;
  scheme: string;
  sourceAsset: string;
  sourceSymbol: string;
  sourceAmount: string;
  audPegged: boolean;
  fxRate: string | null;
  fxSource: string | null;
  fxAsOf: string | null;
  audAmountInclusive: string | null;
  gstComponent: string | null;
  audUnits: string | null;
  gstUnits: string | null;
  service: string;
  description: string;
  resourceUrl: string | null;
  fxStatus: FxStatus;
}

export interface X402LedgerInput {
  txHash: string;
  payer: string;
  settledAt: Date;
  network: string;
  scheme: "exact" | "private-exact";
  sourceAsset: string;
  sourceSymbol: string;
  sourceAmount: string;
  service: string;
  description: string;
  resourceUrl: string | null;
}

export interface LedgerStore {
  insert(row: GstLedgerRow): Promise<void>;
  listSettledBetween(startIso: string, endIso: string): Promise<GstLedgerRow[]>;
}

export function monthWindow(month: string): { start: string; end: string } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const next = m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, "0")}`;
  return { start: `${month}-01T00:00:00.000Z`, end: `${next}-01T00:00:00.000Z` };
}

export interface ServiceMonthCount {
  service: string;
  description: string;
  calls: number;
}

export interface PayerMonthSummary {
  payer: string;
  calls: number;
  pendingFxCalls: number;
  audAmountInclusive: string | null;
  gstComponent: string | null;
  perCallGstSum: string | null;
  services: ServiceMonthCount[];
}

export interface MonthSummary {
  month: string;
  currency: "AUD";
  priceBasis: "gst_inclusive";
  gstRate: "1/11";
  calls: number;
  pendingFxCalls: number;
  audAmountInclusive: string | null;
  gstComponent: string | null;
  perCallGstSum: string | null;
  byPayer: PayerMonthSummary[];
}

function addUnits(rows: GstLedgerRow[]): { aud: bigint; gst: bigint; pending: number; valued: number } {
  let aud = zero();
  let gst = zero();
  let pending = 0;
  let valued = 0;
  for (const row of rows) {
    if (row.fxStatus === "pending" || row.audUnits == null || row.gstUnits == null) {
      pending += 1;
      continue;
    }
    aud += BigInt(row.audUnits);
    gst += BigInt(row.gstUnits);
    valued += 1;
  }
  return { aud, gst, pending, valued };
}

function moneyOrNull(units: bigint, valued: number): string | null {
  if (valued === 0) return null;
  return formatDecimal(units);
}

function summariseGroup(payer: string, rows: GstLedgerRow[]): PayerMonthSummary {
  const totals = addUnits(rows);
  const services = new Map<string, ServiceMonthCount>();
  for (const row of rows) {
    const existing = services.get(row.service);
    if (existing) existing.calls += 1;
    else services.set(row.service, { service: row.service, description: row.description, calls: 1 });
  }
  const valued = totals.valued > 0;
  return {
    payer,
    calls: rows.length,
    pendingFxCalls: totals.pending,
    audAmountInclusive: moneyOrNull(totals.aud, totals.valued),
    gstComponent: valued ? formatDecimal(divRound(totals.aud, eleven())) : null,
    perCallGstSum: moneyOrNull(totals.gst, totals.valued),
    services: [...services.values()],
  };
}

/** Monthly batch: one GST-inclusive total per payer, plus the grand total. */
export function summariseMonth(rows: GstLedgerRow[], month: string): MonthSummary {
  const window = monthWindow(month);
  if (!window) throw new Error("month must be YYYY-MM");
  const inMonth = rows.filter((row) => row.settledAt >= window.start && row.settledAt < window.end);
  const byPayer = new Map<string, GstLedgerRow[]>();
  for (const row of inMonth) {
    const list = byPayer.get(row.payer);
    if (list) list.push(row);
    else byPayer.set(row.payer, [row]);
  }
  const payers = [...byPayer.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([payer, group]) => summariseGroup(payer, group));
  const totals = addUnits(inMonth);
  const valued = totals.valued > 0;
  return {
    month,
    currency: "AUD",
    priceBasis: "gst_inclusive",
    gstRate: "1/11",
    calls: inMonth.length,
    pendingFxCalls: totals.pending,
    audAmountInclusive: moneyOrNull(totals.aud, totals.valued),
    gstComponent: valued ? formatDecimal(divRound(totals.aud, eleven())) : null,
    perCallGstSum: moneyOrNull(totals.gst, totals.valued),
    byPayer: payers,
  };
}

function looksLikeAccount(value: string): boolean {
  if (/^0x[a-fA-F0-9]{40}$/.test(value)) return true;
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

function findPayer(node: unknown, depth = 0): string | null {
  if (!node || typeof node !== "object" || depth > 5) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findPayer(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const rec = node as Record<string, unknown>;
  for (const key of ["payer", "from", "sender"]) {
    const value = rec[key];
    if (typeof value === "string" && looksLikeAccount(value.trim())) return value.trim();
  }
  for (const [key, value] of Object.entries(rec)) {
    const lower = key.toLowerCase();
    if (lower === "feepayer" || lower === "payto" || lower === "to" || lower === "recipient") continue;
    const found = findPayer(value, depth + 1);
    if (found) return found;
  }
  return null;
}

export function settlementTxHash(settlement: unknown): string | null {
  if (!settlement || typeof settlement !== "object") return null;
  const rec = settlement as Record<string, unknown>;
  for (const key of ["transaction", "signature", "txHash", "tx_hash"]) {
    const value = rec[key];
    if (typeof value === "string" && value.trim().length >= 32) return value.trim();
    if (value && typeof value === "object") {
      const nested = (value as { signature?: unknown }).signature;
      if (typeof nested === "string" && nested.trim().length >= 32) return nested.trim();
    }
  }
  return null;
}

export function settlementPayer(settlement: unknown, payload: unknown): string {
  return findPayer(settlement) || findPayer(payload) || "unknown";
}

export function settlementTime(settlement: unknown, now: Date): Date {
  if (!settlement || typeof settlement !== "object") return now;
  const rec = settlement as Record<string, unknown>;
  const iso = rec.timestamp ?? rec.settledAt ?? rec.settled_at;
  if (typeof iso === "string") {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const block = rec.blockTime ?? rec.block_time;
  if (typeof block === "number" && Number.isFinite(block) && block > 1_000_000_000) {
    return new Date(block > 10_000_000_000 ? block : block * 1000);
  }
  return now;
}

function ledgerConfig(): { url: string | undefined; token: string | undefined } {
  return {
    url: process.env.TURSO_LEDGER_URL || process.env.TURSO_DATABASE_URL,
    token: process.env.TURSO_LEDGER_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN,
  };
}

export function ledgerEnvConfigured(): boolean {
  const { url, token } = ledgerConfig();
  return Boolean(url && token);
}

function rowFromDb(raw: Record<string, unknown>): GstLedgerRow {
  const text = (key: string): string | null => {
    const value = raw[key];
    if (value == null) return null;
    const s = String(value);
    return s.length ? s : null;
  };
  const fxStatus = text("fx_status");
  return {
    txHash: text("tx_hash") || "",
    payer: text("payer") || "unknown",
    settledAt: text("settled_at") || "",
    network: text("network") || "",
    scheme: text("scheme") || "",
    sourceAsset: text("source_asset") || "",
    sourceSymbol: text("source_symbol") || "",
    sourceAmount: text("source_amount") || "",
    audPegged: raw.aud_pegged === 1 || raw.aud_pegged === "1" || raw.aud_pegged === true,
    fxRate: text("fx_rate"),
    fxSource: text("fx_source"),
    fxAsOf: text("fx_as_of"),
    audAmountInclusive: text("aud_amount_inclusive"),
    gstComponent: text("gst_component"),
    audUnits: text("aud_units"),
    gstUnits: text("gst_units"),
    service: text("service") || "",
    description: text("description") || "",
    resourceUrl: text("resource_url"),
    fxStatus: fxStatus === "par" || fxStatus === "quoted" || fxStatus === "pending" ? fxStatus : "pending",
  };
}

export function tursoLedgerStore(): LedgerStore {
  return {
    async insert(row) {
      const { url, token } = ledgerConfig();
      await tursoQuery(
        url,
        token,
        `INSERT OR IGNORE INTO x402_gst_ledger (
          tx_hash, payer, settled_at, network, scheme, source_asset, source_symbol, source_amount,
          aud_pegged, fx_rate, fx_source, fx_as_of, aud_amount_inclusive, gst_component,
          aud_units, gst_units, service, description, resource_url, fx_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.txHash,
          row.payer,
          row.settledAt,
          row.network,
          row.scheme,
          row.sourceAsset,
          row.sourceSymbol,
          row.sourceAmount,
          row.audPegged ? 1 : 0,
          row.fxRate ?? "",
          row.fxSource ?? "",
          row.fxAsOf ?? "",
          row.audAmountInclusive ?? "",
          row.gstComponent ?? "",
          row.audUnits ?? "",
          row.gstUnits ?? "",
          row.service,
          row.description,
          row.resourceUrl ?? "",
          row.fxStatus,
          new Date().toISOString(),
        ],
      );
    },
    async listSettledBetween(startIso, endIso) {
      const { url, token } = ledgerConfig();
      const rows = await tursoQuery<Record<string, unknown>>(
        url,
        token,
        `SELECT tx_hash, payer, settled_at, network, scheme, source_asset, source_symbol, source_amount,
                aud_pegged, fx_rate, fx_source, fx_as_of, aud_amount_inclusive, gst_component,
                aud_units, gst_units, service, description, resource_url, fx_status
         FROM x402_gst_ledger
         WHERE settled_at >= ? AND settled_at < ?
         ORDER BY settled_at, tx_hash`,
        [startIso, endIso],
      );
      return rows.map(rowFromDb);
    },
  };
}

export async function recordX402Payment(
  input: X402LedgerInput,
  deps?: { fx?: () => Promise<FxQuote | null>; store?: LedgerStore },
): Promise<void> {
  try {
    if (!input.txHash.trim()) return;
    if (!deps?.store && !ledgerEnvConfigured()) {
      console.error("gst ledger write skipped: ledger database is not configured");
      return;
    }
    const kind = assetFxClass(input.sourceSymbol);
    const fx = kind === "usd" ? await (deps?.fx ?? fetchUsdAudQuote)() : null;
    const valuation = valuePayment({
      symbol: input.sourceSymbol,
      sourceAmount: input.sourceAmount,
      fx,
    });
    const row: GstLedgerRow = {
      txHash: input.txHash.trim(),
      payer: input.payer || "unknown",
      settledAt: input.settledAt.toISOString(),
      network: input.network,
      scheme: input.scheme,
      sourceAsset: input.sourceAsset,
      sourceSymbol: input.sourceSymbol,
      sourceAmount: input.sourceAmount,
      audPegged: valuation.audPegged,
      fxRate: valuation.fxRate,
      fxSource: valuation.fxSource,
      fxAsOf: valuation.fxAsOf,
      audAmountInclusive: valuation.audAmountInclusive,
      gstComponent: valuation.gstComponent,
      audUnits: valuation.audUnits,
      gstUnits: valuation.gstUnits,
      service: input.service,
      description: input.description.slice(0, 500),
      resourceUrl: input.resourceUrl,
      fxStatus: valuation.fxStatus,
    };
    await (deps?.store ?? tursoLedgerStore()).insert(row);
  } catch (e) {
    console.error("gst ledger write failed", e instanceof Error ? e.message : "error");
  }
}

export async function monthlyGstSummary(
  month: string,
  store: LedgerStore = tursoLedgerStore(),
): Promise<MonthSummary & { lines: GstLedgerRow[] }> {
  const window = monthWindow(month);
  if (!window) throw new Error("month must be YYYY-MM");
  const rows = await store.listSettledBetween(window.start, window.end);
  return { ...summariseMonth(rows, month), lines: rows };
}

export function monthSummaryCsv(summary: MonthSummary): string {
  const header = "month,payer,calls,pending_fx_calls,aud_amount_inclusive,gst_component,per_call_gst_sum";
  const lines = summary.byPayer.map((row) =>
    [
      summary.month,
      csvCell(row.payer),
      String(row.calls),
      String(row.pendingFxCalls),
      row.audAmountInclusive ?? "",
      row.gstComponent ?? "",
      row.perCallGstSum ?? "",
    ].join(","),
  );
  lines.push(
    [
      summary.month,
      "TOTAL",
      String(summary.calls),
      String(summary.pendingFxCalls),
      summary.audAmountInclusive ?? "",
      summary.gstComponent ?? "",
      summary.perCallGstSum ?? "",
    ].join(","),
  );
  return [header, ...lines].join("\n") + "\n";
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}
