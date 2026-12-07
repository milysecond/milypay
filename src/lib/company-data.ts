// Australian company and business-name data (bulk register snapshots, refreshed weekly).
// Store: Cloudflare D1 (binding COMPANY_DB), loaded by scripts/company-data/ingest.py.
// Licence: CC BY 3.0 AU. Every response that carries this data includes `attribution`
// and `licence`; see /terms#data-licences.

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PRICE } from "./prices.ts";

export {
  LICENCE,
  DATASETS,
  attributionFor,
  attributionBlock,
  attributionHeader,
  type DatasetKey,
} from "./company-attribution";
import type { DatasetKey } from "./company-attribution";

export {
  normaliseAcn,
  isValidAcn,
  normaliseAbn,
  isValidAbn,
  validateAcn,
  validateAbn,
  validateQuery,
  validateLimit,
  ftsExpr,
  type Invalid,
  type Valid,
} from "./company-validate";
import { ftsExpr } from "./company-validate";

// ---------------------------------------------------------------- code tables

export const COMPANY_STATUS: Record<string, string> = {
  REGD: "Registered",
  DRGD: "Deregistered",
  EXAD: "External administration",
  SOFF: "Strike-off action in progress",
  NOAC: "Not active",
  NRGD: "Not registered",
  PROV: "Provisional",
  DISS: "Dissolved by special Act of Parliament",
  DIV3: "Registration transferred (Div 3)",
  PEND: "Pending (schemes)",
  CNCL: "Cancelled (transferred to another law)",
};
const COMPANY_TYPE: Record<string, string> = {
  APTY: "Australian proprietary company",
  APUB: "Australian public company",
  FNOS: "Foreign company",
  RACN: "Registered Australian body",
  CCIV: "Corporate collective investment vehicle",
};
const COMPANY_CLASS: Record<string, string> = {
  LMSH: "Limited by shares",
  LMGT: "Limited by guarantee",
  LMSG: "Limited by shares and guarantee",
  NLIA: "No liability",
  UNLM: "Unlimited",
  NONE: "No equivalent Australian liability",
};
const COMPANY_SUBCLASS: Record<string, string> = {
  PROP: "Proprietary other",
  PSTC: "Proprietary superannuation trustee company",
  PNPC: "Proprietary non-profit company",
  HUNT: "Proprietary home unit company",
  LIST: "Listed public company",
  ULST: "Unlisted public company",
  ULSN: "Unlisted public non-profit company",
  ULSS: "Unlisted public superannuation trustee company",
  NLTD: "Non-profit public company without 'Limited'",
  LISN: "Licensed to omit 'Limited'",
  LISS: "Licensed to omit 'Limited' (superannuation trustee)",
  PUBF: "Foreign company required to lodge a balance sheet",
  RACA: "Registrable Australian corporation (association)",
  RACO: "Registrable Australian corporation (non-association)",
  STFI: "Small transferring financial institution",
  NONE: "Unknown",
};

const label = (t: Record<string, string>, v: string | null) => (v ? t[v] ?? v : null);

// ---------------------------------------------------------------- D1 access

type D1Result<T> = { results: T[] };
type D1Stmt = { bind(...a: unknown[]): D1Stmt; all<T>(): Promise<D1Result<T>>; first<T>(): Promise<T | null> };
type D1 = { prepare(sql: string): D1Stmt; batch<T>(s: D1Stmt[]): Promise<D1Result<T>[]> };

export class StoreUnavailable extends Error {}

function db(): D1 {
  let env: Record<string, unknown> | undefined;
  try {
    env = getCloudflareContext().env as unknown as Record<string, unknown>;
  } catch {
    env = undefined;
  }
  const d = env?.COMPANY_DB as D1 | undefined;
  if (!d) throw new StoreUnavailable("Company data store is not configured");
  return d;
}

export function storeConfigured(): boolean {
  try {
    db();
    return true;
  } catch {
    return false;
  }
}

interface MetaRow { dataset: DatasetKey; snapshot_date: string; source_modified: string | null; row_count: number }

let metaCache: { at: number; rows: MetaRow[] } | null = null;
export async function datasetMeta(): Promise<Record<DatasetKey, { asAt: string | null; loaded: string; rows: number } | null>> {
  if (!metaCache || Date.now() - metaCache.at > 10 * 60_000) {
    const r = await db()
      .prepare(
        `SELECT m.dataset, m.snapshot_date, m.source_modified, m.row_count FROM dataset_meta m
         JOIN (SELECT dataset, MAX(snapshot_date) s FROM dataset_meta GROUP BY dataset) x
           ON x.dataset = m.dataset AND x.s = m.snapshot_date`,
      )
      .all<MetaRow>();
    metaCache = { at: Date.now(), rows: r.results };
  }
  const out: Record<DatasetKey, { asAt: string | null; loaded: string; rows: number } | null> = { companies: null, business_names: null };
  for (const m of metaCache.rows) {
    out[m.dataset] = { asAt: m.source_modified ? m.source_modified.slice(0, 10) : null, loaded: m.snapshot_date, rows: m.row_count };
  }
  return out;
}

export async function asAtMap(): Promise<Partial<Record<DatasetKey, string | null>>> {
  const m = await datasetMeta();
  return { companies: m.companies?.asAt ?? null, business_names: m.business_names?.asAt ?? null };
}

interface CompanyRow {
  id: number;
  acn: string;
  name: string;
  type: string | null;
  class: string | null;
  subclass: string | null;
  status: string | null;
  reg_date: string | null;
  dereg_date: string | null;
  prev_state: string | null;
  state_reg_num: string | null;
  modified: number;
  current: number;
  abn: string | null;
  current_name: string | null;
  current_name_start: string | null;
}

interface BnRow {
  id: number;
  name: string;
  status: string | null;
  reg_date: string | null;
  cancel_date: string | null;
  state_num: string | null;
  state_of_reg: string | null;
  abn: string | null;
}

interface ChangeRow { snapshot_date: string; change: string; field: string | null; old_value: string | null; new_value: string | null }

export interface BusinessName {
  name: string;
  status: string | null;
  registered: boolean;
  registrationDate: string | null;
  cancellationDate: string | null;
  previousState: string | null;
  formerStateNumber: string | null;
  abn: string | null;
}

function bn(r: BnRow): BusinessName {
  return {
    name: r.name,
    status: r.status === "Deregistered" ? "Cancelled" : r.status,
    registered: r.status === "Registered",
    registrationDate: r.reg_date,
    cancellationDate: r.cancel_date,
    previousState: r.state_of_reg,
    formerStateNumber: r.state_num,
    abn: r.abn,
  };
}

export interface CompanyRecord {
  acn: string;
  abn: string | null;
  name: string;
  status: string | null;
  statusCode: string | null;
  registered: boolean;
  deregistered: boolean;
  type: string | null;
  typeCode: string | null;
  class: string | null;
  subclass: string | null;
  registrationDate: string | null;
  deregistrationDate: string | null;
  currentNameStartDate: string | null;
  previousState: string | null;
  stateRegistrationNumber: string | null;
  /** Earlier names. The register has no per-name dates; currentNameStartDate is when the current name took effect. */
  formerNames: string[];
  businessNames: BusinessName[];
  history: { date: string | null; event: string; field?: string; from?: string | null; to?: string | null; source: "register" | "snapshot_diff" }[];
}

function company(rows: CompanyRow[], bns: BnRow[], changes: ChangeRow[]): CompanyRecord {
  const cur = rows.find((r) => r.current === 1) ?? rows[0];
  const former = rows.filter((r) => r !== cur && r.name !== cur.name);
  const currentNameStart = former.find((r) => r.current_name_start)?.current_name_start ?? null;
  const history: CompanyRecord["history"] = [];
  if (cur.reg_date) history.push({ date: cur.reg_date, event: "registered", source: "register" });
  // The register gives the date the current name took effect, not when each former
  // name started or ended, so record one name-change event.
  if (former.length && currentNameStart)
    history.push({ date: currentNameStart, event: "name_changed", field: "name", from: null, to: cur.name, source: "register" });
  if (cur.dereg_date) history.push({ date: cur.dereg_date, event: "deregistered", source: "register" });
  for (const c of changes) {
    history.push({
      date: c.snapshot_date,
      event: c.change,
      ...(c.field ? { field: c.field } : {}),
      from: c.field === "status" ? label(COMPANY_STATUS, c.old_value) : c.old_value,
      to: c.field === "status" ? label(COMPANY_STATUS, c.new_value) : c.new_value,
      source: "snapshot_diff",
    });
  }
  history.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  return {
    acn: cur.acn,
    abn: cur.abn,
    name: cur.name,
    status: label(COMPANY_STATUS, cur.status),
    statusCode: cur.status,
    registered: cur.status === "REGD",
    deregistered: cur.status === "DRGD",
    type: label(COMPANY_TYPE, cur.type),
    typeCode: cur.type,
    class: label(COMPANY_CLASS, cur.class),
    subclass: label(COMPANY_SUBCLASS, cur.subclass),
    registrationDate: cur.reg_date,
    deregistrationDate: cur.dereg_date,
    currentNameStartDate: currentNameStart,
    previousState: cur.prev_state ? cur.prev_state.trim() : null,
    stateRegistrationNumber: cur.state_reg_num,
    formerNames: [...new Set(former.map((f) => f.name))],
    businessNames: bns.map(bn),
    history,
  };
}

const COMPANY_COLS =
  "id, acn, name, type, class, subclass, status, reg_date, dereg_date, prev_state, state_reg_num, modified, current, abn, current_name, current_name_start";
const BN_COLS = "id, name, status, reg_date, cancel_date, state_num, state_of_reg, abn";

async function companyBy(col: "acn" | "abn", v: string): Promise<CompanyRecord | null> {
  const d = db();
  const [rows] = await d.batch<CompanyRow>([d.prepare(`SELECT ${COMPANY_COLS} FROM companies WHERE ${col} = ? ORDER BY current DESC, id`).bind(v)]);
  if (!rows.results.length) return null;
  const acn = rows.results[0].acn;
  const abn = rows.results.find((r) => r.abn)?.abn ?? null;
  const [bns, changes] = await d.batch<unknown>([
    abn
      ? d.prepare(`SELECT ${BN_COLS} FROM business_names WHERE abn = ? ORDER BY (status = 'Registered') DESC, reg_date DESC LIMIT 50`).bind(abn)
      : d.prepare(`SELECT ${BN_COLS} FROM business_names WHERE 0`),
    d.prepare(`SELECT snapshot_date, change, field, old_value, new_value FROM company_changes WHERE acn = ? ORDER BY snapshot_date LIMIT 100`).bind(acn),
  ]);
  return company(
    rows.results.filter((r) => r.acn === acn),
    bns.results as BnRow[],
    changes.results as ChangeRow[],
  );
}

export const companyByAcn = (acn: string) => companyBy("acn", acn);
export const companyByAbn = (abn: string) => companyBy("abn", abn);

export interface CompanyMatch {
  acn: string;
  abn: string | null;
  name: string;
  matchedName: string;
  matchedFormerName: boolean;
  status: string | null;
  statusCode: string | null;
  registrationDate: string | null;
  deregistrationDate: string | null;
}

export type CompanyStatusFilter = "all" | "registered" | "deregistered";

export async function searchCompanies(q: string, limit: number, status: CompanyStatusFilter = "all"): Promise<CompanyMatch[]> {
  const d = db();
  const where = status === "registered" ? "AND c.status = 'REGD'" : status === "deregistered" ? "AND c.status = 'DRGD'" : "";
  const r = await d
    .prepare(
      `SELECT ${COMPANY_COLS.split(", ").map((c) => "c." + c).join(", ")}
       FROM companies_fts f JOIN companies c ON c.id = f.rowid
       WHERE companies_fts MATCH ? ${where} ORDER BY f.rank LIMIT ?`,
    )
    .bind(ftsExpr(q), limit * 4)
    .all<CompanyRow>();
  const byAcn = new Map<string, CompanyMatch>();
  for (const row of r.results) {
    if (byAcn.has(row.acn)) continue;
    byAcn.set(row.acn, {
      acn: row.acn,
      abn: row.abn,
      name: row.current === 1 ? row.name : row.current_name ?? row.name,
      matchedName: row.name,
      matchedFormerName: row.current !== 1,
      status: label(COMPANY_STATUS, row.status),
      statusCode: row.status,
      registrationDate: row.reg_date,
      deregistrationDate: row.dereg_date,
    });
    if (byAcn.size >= limit) break;
  }
  return [...byAcn.values()];
}

export type BnStatusFilter = "all" | "registered" | "cancelled";

export async function searchBusinessNames(q: string, limit: number, status: BnStatusFilter = "all"): Promise<BusinessName[]> {
  const where = status === "registered" ? "AND b.status = 'Registered'" : status === "cancelled" ? "AND b.status <> 'Registered'" : "";
  const r = await db()
    .prepare(
      `SELECT ${BN_COLS.split(", ").map((c) => "b." + c).join(", ")}
       FROM business_names_fts f JOIN business_names b ON b.id = f.rowid
       WHERE business_names_fts MATCH ? ${where} ORDER BY f.rank LIMIT ?`,
    )
    .bind(ftsExpr(q), limit)
    .all<BnRow>();
  return r.results.map(bn);
}

export async function businessNamesByAbn(abn: string): Promise<{ businessNames: BusinessName[]; company: { acn: string; name: string; status: string | null } | null; history: { date: string; event: string; name: string; field?: string; from?: string | null; to?: string | null }[] }> {
  const d = db();
  const [names, co, ch] = await d.batch<unknown>([
    d.prepare(`SELECT ${BN_COLS} FROM business_names WHERE abn = ? ORDER BY (status = 'Registered') DESC, reg_date DESC LIMIT 200`).bind(abn),
    d.prepare(`SELECT acn, name, status FROM companies WHERE abn = ? AND current = 1 LIMIT 1`).bind(abn),
    d.prepare(`SELECT name, snapshot_date, change, field, old_value, new_value FROM business_name_changes WHERE abn = ? ORDER BY snapshot_date LIMIT 200`).bind(abn),
  ]);
  const c = (co.results as { acn: string; name: string; status: string }[])[0];
  return {
    businessNames: (names.results as BnRow[]).map(bn),
    company: c ? { acn: c.acn, name: c.name, status: label(COMPANY_STATUS, c.status) } : null,
    history: (ch.results as (ChangeRow & { name: string })[]).map((x) => ({
      date: x.snapshot_date,
      event: x.change,
      name: x.name,
      ...(x.field ? { field: x.field, from: x.old_value, to: x.new_value } : {}),
    })),
  };
}

// ---------------------------------------------------------------- catalogue

export const COMPANY_DATA_ROUTES = [
  { method: "GET", path: "/au-company/acn/{acn}", price: PRICE.companyLookup, description: "Company by ACN: status, type, class, registration and deregistration dates, former names, business names held, change history." },
  { method: "GET", path: "/au-company/abn/{abn}", price: PRICE.companyLookup, description: "Company by ABN, same record as the ACN lookup." },
  { method: "GET", path: "/au-company/search?name={name}&status={all|registered|deregistered}", price: PRICE.companySearch, description: "Company name search across current and former names." },
  { method: "GET", path: "/au-company/deregistered?q={name}", price: PRICE.companySearch, description: "Search deregistered companies by name, with deregistration dates." },
  { method: "GET", path: "/au-company/business-names/search?q={name}&status={all|registered|cancelled}", price: PRICE.companySearch, description: "Business-name search: status, registration and cancellation dates, previous state, holder ABN." },
  { method: "GET", path: "/au-business-names/{abn}", price: PRICE.companyLookup, description: "Every business name held by an ABN, with status and dates." },
  { method: "GET", path: "/au-company/sample", price: PRICE.free, description: "Free sample responses (fixed records)." },
  { method: "GET", path: "/au-company", price: PRICE.free, description: "Free catalogue: routes, prices, fields, data dates, licence." },
] as const;

export const COVERAGE_NOTES = [
  "Weekly register snapshots. Not real time: check the live register for anything time-critical.",
  "Companies deregistered more than about 12 months ago, and business names cancelled more than about 12 months ago, drop out of the snapshot.",
  "Change history before the first snapshot comes from register dates (registration, renames, deregistration). Later changes come from week-on-week snapshot diffs.",
  "Business names do not carry a state of operation. previousState is the state register that held the name before national registration in May 2012.",
];
