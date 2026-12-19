/**
 * Australian National Electricity Market (NEM) live summary.
 * Upstream: public NEM dashboard summary feed (elecSummary). The previous
 * visualisations host was retired (DNS NXDOMAIN).
 *
 * The dashboard feed needs a public key published in the dashboard's
 * config.json, sent as the x-api-key header. The key is cached in memory
 * (per isolate) for 1 hour and refreshed once if the summary returns 401/403.
 *
 * Market notices come from the public NEM report directory listing plus the
 * most recent individual notice files. If that fails, notices degrade to an
 * empty list instead of failing the request.
 *
 * Regions: NSW1, QLD1, SA1, TAS1, VIC1
 */

const DASHBOARD_ORIGIN = "https://dashboards.public.aemo.com.au";
const DASHBOARD_CONFIG_URL = `${DASHBOARD_ORIGIN}/config.json`;
const AEMO_SUMMARY_URL = `${DASHBOARD_ORIGIN}/NEM/v1/PWS/NEMDashboard/elecSummary`;
const NOTICE_DIR_URL = "https://nemweb.com.au/Reports/CURRENT/Market_Notice/";

const UA = "Milypay/1.0 (+https://milypay.xyz; AEMO NEM proxy)";

const KEY_TTL_MS = 60 * 60_000;
const SUMMARY_TTL_MS = 30_000;
const NOTICE_LIST_TTL_MS = 5 * 60_000;

export const NEM_REGIONS = ["NSW1", "QLD1", "SA1", "TAS1", "VIC1"] as const;
export type NemRegion = (typeof NEM_REGIONS)[number];

export const REGION_META: Record<
  NemRegion,
  { name: string; state: string }
> = {
  NSW1: { name: "New South Wales", state: "NSW" },
  QLD1: { name: "Queensland", state: "QLD" },
  SA1: { name: "South Australia", state: "SA" },
  TAS1: { name: "Tasmania", state: "TAS" },
  VIC1: { name: "Victoria", state: "VIC" },
};

/** camelCase rows from the dashboard elecSummary feed. */
type DashSummaryRow = {
  settlementDate?: string;
  regionId?: string;
  price?: number;
  priceStatus?: string;
  apcFlag?: number;
  marketsuspendedFlag?: number;
  marketSuspendedFlag?: number;
  totalDemand?: number;
  netInterchange?: number;
  scheduledGeneration?: number;
  semischeduledGeneration?: number;
  semiScheduledGeneration?: number;
  interconnectorFlows?: string;
};

type DashPriceRow = {
  regionId?: string;
  rrp?: number;
  raiseRegRrp?: number;
  lowerRegRrp?: number;
  raise1SecRrp?: number;
  raise6SecRrp?: number;
  raise60SecRrp?: number;
  raise5MinRrp?: number;
  lower1SecRrp?: number;
  lower6SecRrp?: number;
  lower60SecRrp?: number;
  lower5MinRrp?: number;
};

type DashPayload = {
  data?: {
    summary?: DashSummaryRow[];
    prices?: DashPriceRow[];
  } | null;
  errors?: unknown[];
};

export type InterconnectorFlow = {
  name: string;
  mw: number | null;
  exportLimitMw: number | null;
  importLimitMw: number | null;
};

export type NemRegionSnapshot = {
  regionId: NemRegion;
  name: string;
  state: string;
  settlementTime: string | null;
  priceAudPerMwh: number | null;
  priceStatus: string | null;
  totalDemandMw: number | null;
  scheduledGenerationMw: number | null;
  semiScheduledGenerationMw: number | null;
  netInterchangeMw: number | null;
  marketSuspended: boolean;
  administeredPriceCap: boolean;
  fcas: {
    raiseReg: number | null;
    lowerReg: number | null;
    raise1s: number | null;
    raise6s: number | null;
    raise60s: number | null;
    raise5min: number | null;
    lower1s: number | null;
    lower6s: number | null;
    lower60s: number | null;
    lower5min: number | null;
  } | null;
  interconnectors: InterconnectorFlow[];
};

const ATTRIBUTION =
  "Source: Australian Energy Market Operator (AEMO) NEM data dashboard / ELEC_NEM_SUMMARY. Not an official AEMO product. Prices are wholesale spot ($/MWh), not retail.";

function parseInterconnectors(raw?: string): InterconnectorFlow[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as {
      name?: string;
      value?: number;
      exportlimit?: number;
      importlimit?: number;
    }[];
    if (!Array.isArray(arr)) return [];
    return arr.map((x) => ({
      name: x.name || "unknown",
      mw: typeof x.value === "number" ? x.value : null,
      exportLimitMw: typeof x.exportlimit === "number" ? x.exportlimit : null,
      importLimitMw: typeof x.importlimit === "number" ? x.importlimit : null,
    }));
  } catch {
    return [];
  }
}

function normRegion(id: string): NemRegion | null {
  const u = id.trim().toUpperCase();
  const aliases: Record<string, NemRegion> = {
    NSW: "NSW1",
    NSW1: "NSW1",
    QLD: "QLD1",
    QLD1: "QLD1",
    SA: "SA1",
    SA1: "SA1",
    TAS: "TAS1",
    TAS1: "TAS1",
    VIC: "VIC1",
    VIC1: "VIC1",
  };
  return aliases[u] || null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// --- Public dashboard key (cached in memory) ---

let keyCache: { key: string; at: number } | null = null;
let keyInflight: Promise<string> | null = null;

async function fetchDashboardKey(): Promise<string> {
  const res = await fetch(DASHBOARD_CONFIG_URL, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`NEM dashboard config failed (${res.status})`);
  }
  const cfg = (await res.json()) as { xApiKey?: string };
  const key = typeof cfg.xApiKey === "string" ? cfg.xApiKey.trim() : "";
  if (!key) throw new Error("NEM dashboard config missing key");
  keyCache = { key, at: Date.now() };
  return key;
}

async function getDashboardKey(forceRefresh = false): Promise<string> {
  if (!forceRefresh && keyCache && Date.now() - keyCache.at < KEY_TTL_MS) {
    return keyCache.key;
  }
  if (!keyInflight) {
    keyInflight = fetchDashboardKey().finally(() => {
      keyInflight = null;
    });
  }
  return keyInflight;
}

function summaryRequest(key: string) {
  return fetch(AEMO_SUMMARY_URL, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      "x-api-key": key,
    },
    signal: AbortSignal.timeout(15_000),
  });
}

let summaryCache: { at: number; payload: DashPayload } | null = null;
let summaryInflight: Promise<DashPayload> | null = null;

async function loadSummary(): Promise<DashPayload> {
  let key = await getDashboardKey();
  let res = await summaryRequest(key);
  if (res.status === 401 || res.status === 403) {
    // Key may have rotated: refresh once and retry.
    key = await getDashboardKey(true);
    res = await summaryRequest(key);
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`NEM summary failed (${res.status}): ${t.slice(0, 160)}`);
  }
  const payload = (await res.json()) as DashPayload;
  if (!payload?.data || !Array.isArray(payload.data.summary) || payload.data.summary.length === 0) {
    throw new Error("NEM summary returned no regions");
  }
  summaryCache = { at: Date.now(), payload };
  return payload;
}

async function fetchAemoSummary(): Promise<DashPayload> {
  if (summaryCache && Date.now() - summaryCache.at < SUMMARY_TTL_MS) {
    return summaryCache.payload;
  }
  if (!summaryInflight) {
    summaryInflight = loadSummary().finally(() => {
      summaryInflight = null;
    });
  }
  return summaryInflight;
}

function buildSnapshots(payload: DashPayload): NemRegionSnapshot[] {
  const pricesByRegion = new Map<string, DashPriceRow>();
  for (const p of payload.data?.prices || []) {
    if (p.regionId) pricesByRegion.set(p.regionId.toUpperCase(), p);
  }

  const out: NemRegionSnapshot[] = [];
  for (const row of payload.data?.summary || []) {
    const rid = (row.regionId || "").toUpperCase();
    const region = normRegion(rid);
    if (!region) continue;
    const meta = REGION_META[region];
    const fcas = pricesByRegion.get(region);
    const suspended = row.marketsuspendedFlag ?? row.marketSuspendedFlag;
    const semi = row.semischeduledGeneration ?? row.semiScheduledGeneration;
    out.push({
      regionId: region,
      name: meta.name,
      state: meta.state,
      settlementTime: row.settlementDate || null,
      priceAudPerMwh: num(row.price),
      priceStatus: row.priceStatus || null,
      totalDemandMw: num(row.totalDemand),
      scheduledGenerationMw: num(row.scheduledGeneration),
      semiScheduledGenerationMw: num(semi),
      netInterchangeMw: num(row.netInterchange),
      marketSuspended: Boolean(suspended),
      administeredPriceCap: Boolean(row.apcFlag),
      fcas: fcas
        ? {
            raiseReg: num(fcas.raiseRegRrp),
            lowerReg: num(fcas.lowerRegRrp),
            raise1s: num(fcas.raise1SecRrp),
            raise6s: num(fcas.raise6SecRrp),
            raise60s: num(fcas.raise60SecRrp),
            raise5min: num(fcas.raise5MinRrp),
            lower1s: num(fcas.lower1SecRrp),
            lower6s: num(fcas.lower6SecRrp),
            lower60s: num(fcas.lower60SecRrp),
            lower5min: num(fcas.lower5MinRrp),
          }
        : null,
      interconnectors: parseInterconnectors(row.interconnectorFlows),
    });
  }

  // stable region order
  out.sort(
    (a, b) => NEM_REGIONS.indexOf(a.regionId) - NEM_REGIONS.indexOf(b.regionId),
  );
  return out;
}

export function listEnergyProducts() {
  return {
    products: [
      {
        id: "nem",
        name: "National Electricity Market (NEM)",
        operator: "AEMO",
        regions: NEM_REGIONS.map((id) => ({ id, ...REGION_META[id] })),
        endpoints: [
          "/au-energy/nem",
          "/au-energy/nem/{region}",
          "/au-energy/notices",
        ],
      },
    ],
    planned: [
      {
        id: "gas",
        name: "Gas Bulletin Board",
        notes: "AEMO GBB — bulk/portal, not a clean public REST API yet.",
      },
      {
        id: "water",
        name: "Water utilities",
        notes: "State-by-state; no national retail water API.",
      },
    ],
    attribution: ATTRIBUTION,
  };
}

export async function getNemSummary() {
  const payload = await fetchAemoSummary();
  const regions = buildSnapshots(payload);
  if (regions.length === 0) throw new Error("NEM summary returned no known regions");
  const settlementTime = regions.find((r) => r.settlementTime)?.settlementTime || null;
  return {
    market: "NEM",
    settlementTime,
    regionCount: regions.length,
    regions,
    attribution: ATTRIBUTION,
    source: AEMO_SUMMARY_URL,
  };
}

export async function getNemRegion(regionInput: string) {
  const region = normRegion(regionInput);
  if (!region) {
    throw new Error(
      `Unknown NEM region '${regionInput}'. Use NSW1, QLD1, SA1, TAS1, or VIC1 (or NSW/QLD/SA/TAS/VIC).`,
    );
  }
  const summary = await getNemSummary();
  const snap = summary.regions.find((r) => r.regionId === region);
  if (!snap) {
    throw new Error(`No live data for region ${region}`);
  }
  return {
    market: "NEM",
    ...snap,
    attribution: ATTRIBUTION,
    source: AEMO_SUMMARY_URL,
  };
}

// --- Market notices ---

export type NemNotice = {
  id: number | null;
  effectiveAt: string | null;
  type: string | null;
  reference: string | null;
  reason: string | null;
};

type NoticeFile = { file: string; id: number };

let noticeListCache: { at: number; files: NoticeFile[] } | null = null;
const noticeCache = new Map<string, NemNotice>();

async function listNoticeFiles(): Promise<NoticeFile[]> {
  if (noticeListCache && Date.now() - noticeListCache.at < NOTICE_LIST_TTL_MS) {
    return noticeListCache.files;
  }
  const res = await fetch(NOTICE_DIR_URL, {
    headers: { "User-Agent": UA, Accept: "text/html" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Market notice listing failed (${res.status})`);
  const html = await res.text();
  const files: NoticeFile[] = [];
  const seen = new Set<number>();
  const re = /NEMITWEB1_MKTNOTICE_\d{8}\.R(\d+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const id = Number(m[1]);
    if (!Number.isFinite(id) || seen.has(id)) continue;
    seen.add(id);
    files.push({ file: m[0], id });
  }
  // Newest first.
  files.sort((a, b) => b.id - a.id);
  noticeListCache = { at: Date.now(), files };
  return files;
}

const MONTHS: Record<string, string> = {
  "01": "01", "02": "02", "03": "03", "04": "04", "05": "05", "06": "06",
  "07": "07", "08": "08", "09": "09", "10": "10", "11": "11", "12": "12",
};

/** "19/12/2026" + "14:54:35" -> "2026-12-19T14:54:35" (NEM time, AEST). */
function noticeTime(date?: string, time?: string): string | null {
  if (!date) return null;
  const d = date.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!d || !MONTHS[d[2]]) return date.trim();
  const t = (time || "").trim();
  return `${d[3]}-${d[2]}-${d[1]}${/^\d{2}:\d{2}(:\d{2})?$/.test(t) ? `T${t}` : ""}`;
}

function field(text: string, label: string): string | undefined {
  const re = new RegExp(`^${label}\\s*:\\s*(.*)$`, "im");
  const m = text.match(re);
  return m ? m[1].trim() : undefined;
}

export function parseMarketNotice(text: string, fallbackId?: number): NemNotice {
  const idRaw = field(text, "Notice ID");
  const id = idRaw && /^\d+$/.test(idRaw) ? Number(idRaw) : fallbackId ?? null;
  const creation = text.match(/Creation Date\s*:\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})/i);
  const issue = field(text, "Issue Date");
  const effectiveAt = creation
    ? noticeTime(creation[1], creation[2])
    : noticeTime(issue);

  // External Reference may wrap onto following lines until a blank line / dashes.
  let reference: string | null = null;
  const refIdx = text.search(/^External Reference\s*:/im);
  if (refIdx >= 0) {
    const tail = text.slice(refIdx).split("\n");
    const parts = [tail[0].replace(/^External Reference\s*:\s*/i, "")];
    for (let i = 1; i < tail.length; i++) {
      const line = tail[i];
      if (!line.trim() || /^-{5,}/.test(line.trim())) break;
      parts.push(line.trim());
    }
    reference = parts.join(" ").replace(/\s+/g, " ").trim() || null;
  }

  let reason: string | null = null;
  const reasonMatch = text.match(/^Reason\s*:\s*$([\s\S]*?)(?:^-{5,}\s*$|^END OF REPORT)/im);
  if (reasonMatch) {
    reason = reasonMatch[1].replace(/\r/g, "").trim() || null;
  }

  return {
    id,
    effectiveAt,
    type: field(text, "Notice Type ID") || null,
    reference,
    reason,
  };
}

async function fetchNotice(f: NoticeFile): Promise<NemNotice | null> {
  const cached = noticeCache.get(f.file);
  if (cached) return cached;
  const res = await fetch(`${NOTICE_DIR_URL}${f.file}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const text = await res.text();
  const parsed = parseMarketNotice(text, f.id);
  if (noticeCache.size > 200) noticeCache.clear();
  noticeCache.set(f.file, parsed);
  return parsed;
}

export async function getNemNotices(opts?: { limit?: number }) {
  const rawLimit = opts?.limit;
  const limit = Math.min(
    Math.max(Number.isFinite(rawLimit) && rawLimit ? (rawLimit as number) : 20, 1),
    50,
  );
  let notices: NemNotice[] = [];
  try {
    const files = (await listNoticeFiles()).slice(0, limit);
    const results = await Promise.all(
      files.map((f) => fetchNotice(f).catch(() => null)),
    );
    notices = results.filter((n): n is NemNotice => n !== null);
  } catch (e) {
    console.error(
      "nem market notices failed",
      e instanceof Error ? e.message.slice(0, 120) : "error",
    );
  }
  return {
    market: "NEM",
    count: notices.length,
    notices,
    attribution: ATTRIBUTION,
    source: NOTICE_DIR_URL,
  };
}
