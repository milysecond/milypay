/**
 * ABS Data API client (SDMX 2.1 REST).
 * Upstream: https://data.api.abs.gov.au/rest/
 * Docs: https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide
 * No API key required.
 */

import { apiError } from "@/lib/errors";

const ABS_BASE = process.env.ABS_DATA_API_URL || "https://data.api.abs.gov.au/rest";
const UA = "Milypay/1.0 (+https://milypay.xyz; ABS data reseller)";

export type AbsDataflow = {
  id: string;
  agency: string;
  version?: string;
  name: string;
  description?: string;
};

export type AbsObservation = {
  period: string;
  value: number | null;
};

export type AbsSeries = {
  key: string;
  dimensions: Record<string, { id: string; name?: string }>;
  observations: AbsObservation[];
};

async function absFetch(path: string, accept: string): Promise<Response> {
  const url = path.startsWith("http") ? path : `${ABS_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    headers: {
      Accept: accept,
      "User-Agent": UA,
    },
    signal: AbortSignal.timeout(28_000),
  });
  return res;
}

/**
 * Last-good cache. Successful upstream bodies are kept in the Workers Cache API
 * (per data centre, no extra binding) and in a small per-isolate memory map, so
 * that when the ABS Data API is unavailable we can serve the last successful
 * response, clearly marked as stale, instead of a 503. Nothing is cached until a
 * request has succeeded, and cache failures never fail a request.
 */
const LAST_GOOD_TTL_S = 30 * 24 * 3600;
const LAST_GOOD_MAX_CHARS = 4_000_000;
const MEMORY_MAX_ENTRIES = 32;
const memoryLastGood = new Map<string, { text: string; storedAt: string }>();

type LastGood = { text: string; storedAt: string };

function lastGoodRequest(kind: string, path: string): Request {
  return new Request(
    "https://milypay.xyz/__abs-last-good/" + kind + "?p=" + encodeURIComponent(path),
  );
}

function edgeCache(): Cache | undefined {
  try {
    return (globalThis as { caches?: { default?: Cache } }).caches?.default;
  } catch {
    return undefined;
  }
}

async function saveLastGood(kind: string, path: string, text: string): Promise<void> {
  if (!text || text.length > LAST_GOOD_MAX_CHARS) return;
  const storedAt = new Date().toISOString();
  const memKey = kind + " " + path;
  memoryLastGood.delete(memKey);
  memoryLastGood.set(memKey, { text, storedAt });
  while (memoryLastGood.size > MEMORY_MAX_ENTRIES) {
    const oldest = memoryLastGood.keys().next().value;
    if (oldest === undefined) break;
    memoryLastGood.delete(oldest);
  }
  try {
    const cache = edgeCache();
    if (!cache) return;
    await cache.put(
      lastGoodRequest(kind, path),
      new Response(JSON.stringify({ text, storedAt }), {
        headers: {
          "content-type": "application/json",
          "cache-control": "public, max-age=" + LAST_GOOD_TTL_S,
        },
      }),
    );
  } catch {
    // Cache is best-effort.
  }
}

async function loadLastGood(kind: string, path: string): Promise<LastGood | null> {
  const mem = memoryLastGood.get(kind + " " + path);
  if (mem) return mem;
  try {
    const cache = edgeCache();
    if (!cache) return null;
    const hit = await cache.match(lastGoodRequest(kind, path));
    if (!hit) return null;
    const parsed = (await hit.json()) as Partial<LastGood>;
    if (typeof parsed?.text !== "string" || typeof parsed?.storedAt !== "string") return null;
    return { text: parsed.text, storedAt: parsed.storedAt };
  } catch {
    return null;
  }
}

export type AbsStaleInfo = {
  /** True when the ABS Data API was unavailable and a cached earlier response is returned. */
  stale: true;
  /** When the cached response was originally fetched from the ABS (ISO 8601, UTC). */
  cachedAt: string;
  notice: string;
};

function staleInfo(storedAt: string): AbsStaleInfo {
  return {
    stale: true,
    cachedAt: storedAt,
    notice:
      "ABS data temporarily unavailable: the ABS Data API did not respond, so this is the last successful response, cached at " +
      storedAt +
      ".",
  };
}

/** ABS announced its website and Data API are offline until 9am 4 January 2027 AEDT. */
const ABS_EXPECTED_BACK_MS = Date.parse("2027-01-04T09:00:00+11:00");
const ABS_EXPECTED_BACK_HTTP = new Date(ABS_EXPECTED_BACK_MS).toUTCString();

/** Seconds (or HTTP date) for Retry-After while the ABS outage is announced. */
export function absRetryAfter(now = Date.now()): string {
  if (now < ABS_EXPECTED_BACK_MS) return ABS_EXPECTED_BACK_HTTP;
  return "3600";
}

/**
 * Fetch an SDMX structure (JSON) response and parse it, mapping upstream failures
 * to AbsError the same way getData() does. Never includes the upstream body in the error.
 */
async function absStructureJson(path: string, logLabel: string): Promise<unknown> {
  const accept = "application/vnd.sdmx.structure+json;version=1.0;charset=utf-8";
  let failure: AbsError | null = null;
  let text: string | null = null;
  try {
    const res = await absFetch(path, accept);
    if (res.status === 404) throw new AbsError("ABS dataflow not found", 404);
    if (res.status === 400) throw new AbsError("ABS rejected the dataflow request", 400);
    if (!res.ok) {
      console.error(logLabel, res.status);
      failure = new AbsError("ABS Data API temporarily unavailable", 503);
    } else {
      text = await res.text().catch(() => {
        failure = new AbsError("ABS Data API temporarily unavailable", 503);
        return null;
      });
    }
  } catch (e) {
    if (e instanceof AbsError && e.status !== 503) throw e;
    failure = new AbsError("ABS Data API temporarily unavailable", 503);
  }

  let parsed: unknown;
  if (text !== null && !failure) {
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      failure = new AbsError("ABS Data API returned an unreadable response", 503);
    }
  }
  if (!failure && text !== null) {
    await saveLastGood("structure", path, text);
    return parsed;
  }

  const cached = await loadLastGood("structure", path);
  if (cached) {
    try {
      const d = cached.text ? JSON.parse(cached.text) : {};
      if (d && typeof d === "object") {
        Object.defineProperty(d, STALE, { value: staleInfo(cached.storedAt), enumerable: false });
      }
      return d;
    } catch {
      // fall through to the error
    }
  }
  throw failure ?? new AbsError("ABS Data API temporarily unavailable", 503);
}

const STALE = Symbol("abs-stale");

/** Copy stale markers from a cached upstream body onto the normalised result. */
function withStale<T extends object>(result: T, source: unknown): T {
  const info =
    source && typeof source === "object"
      ? (source as Record<symbol, AbsStaleInfo | undefined>)[STALE]
      : undefined;
  return info ? { ...result, ...info } : result;
}

function flowName(f: {
  name?: string;
  names?: Record<string, string>;
  description?: string;
  descriptions?: Record<string, string>;
}): { name: string; description?: string } {
  const name = f.name || f.names?.en || f.names?.["en"] || "Untitled";
  const description = f.description || f.descriptions?.en || f.descriptions?.["en"];
  return { name, description };
}

/** List ABS dataflows (cached briefly by caller). */
export async function listDataflows(opts?: {
  q?: string;
  limit?: number;
}): Promise<{ count: number; total: number; dataflows: AbsDataflow[]; attribution: string }> {
  const d = (await absStructureJson(
    "/dataflow/ABS?detail=allstubs",
    "abs dataflow list failed",
  )) as {
    data?: {
      dataflows?: {
        id: string;
        agencyID?: string;
        version?: string;
        name?: string;
        names?: Record<string, string>;
        description?: string;
        descriptions?: Record<string, string>;
      }[];
    };
  };
  let flows = (d.data?.dataflows || []).map((f) => {
    const { name, description } = flowName(f);
    return {
      id: f.id,
      agency: f.agencyID || "ABS",
      version: f.version,
      name,
      description,
    } satisfies AbsDataflow;
  });

  const q = (opts?.q || "").trim().toLowerCase();
  if (q) {
    flows = flows.filter(
      (f) =>
        f.id.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        (f.description || "").toLowerCase().includes(q),
    );
  }

  const total = flows.length;
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 200);
  flows = flows.slice(0, limit);

  return withStale(
    {
      count: flows.length,
      total,
      dataflows: flows,
      attribution:
        "Source: Australian Bureau of Statistics (ABS) Data API — data.api.abs.gov.au. Licensed under Creative Commons Attribution 4.0 International.",
    },
    d,
  );
}

/** Dataflow structure/metadata. */
export async function getDataflow(id: string): Promise<Record<string, unknown>> {
  const flowId = id.trim().toUpperCase();
  if (!/^[A-Z0-9_]+$/.test(flowId)) {
    throw new AbsError("Invalid dataflow id", 400);
  }
  const d = (await absStructureJson(
    `/dataflow/ABS/${encodeURIComponent(flowId)}/latest?references=all`,
    "abs dataflow failed",
  )) as Record<string, unknown>;
  return withStale(
    {
      dataflow: flowId,
      agency: "ABS",
      raw: d,
      attribution:
        "Source: Australian Bureau of Statistics (ABS) Data API — data.api.abs.gov.au. Licensed under Creative Commons Attribution 4.0 International.",
    },
    d,
  );
}

type AbsDimValue = {
  id: string;
  name?: string;
  names?: Record<string, string>;
  start?: string;
};
type AbsDim = {
  id: string;
  name?: string;
  names?: Record<string, string>;
  keyPosition?: number;
  values?: AbsDimValue[];
};
type AbsStructure = {
  name?: string;
  names?: Record<string, string>;
  description?: string;
  descriptions?: Record<string, string>;
  dimensions?: { series?: AbsDim[]; observation?: AbsDim[] };
};

export class AbsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Clean JSON error for ABS routes (never echoes upstream bodies). */
export function absErrorResponse(e: unknown) {
  const status = e instanceof AbsError ? e.status : 503;
  const message = e instanceof AbsError ? e.message : "ABS Data API temporarily unavailable";
  const code =
    status === 400 ? "bad_request" : status === 404 ? "not_found" : "service_unavailable";
  if (status !== 503) return apiError(status, code, message);
  const retryAfter = absRetryAfter();
  const extra: Record<string, unknown> = { retryAfter };
  if (Date.now() < ABS_EXPECTED_BACK_MS) {
    extra.detail =
      "The ABS has taken its website and Data API offline as a precautionary measure and expects them back from 9am 4 January 2027 AEDT.";
    extra.expectedRecovery = "2027-01-04T09:00:00+11:00";
  }
  return apiError(status, code, message, extra, {
    "Retry-After": retryAfter,
    "Cache-Control": "no-store",
  });
}

/** Cache headers for a successful ABS response; stale fallbacks are never cached by clients. */
export function absCacheHeaders(result: unknown, maxAge: number): Record<string, string> {
  const stale = !!result && typeof result === "object" && (result as { stale?: boolean }).stale === true;
  return { "Cache-Control": stale ? "no-store" : "public, max-age=" + maxAge };
}

/** Upstream SDMX period ids sort chronologically as strings within one frequency (2024-Q1, 2024-01, 2024). */
function comparePeriods(a: { period: string; start?: string }, b: { period: string; start?: string }) {
  if (a.start && b.start) return a.start.localeCompare(b.start);
  return a.period.localeCompare(b.period, "en", { numeric: true });
}

export type AbsDataQuery = {
  /** Dataflow id e.g. CPI */
  dataflow: string;
  /** SDMX key path e.g. 1.10001.10.50.Q or "all" */
  key?: string;
  startPeriod?: string;
  endPeriod?: string;
  /** ABS agency default ABS */
  agency?: string;
  version?: string;
};

/** Fetch and normalise a data query into series + observations. */
export async function getData(q: AbsDataQuery & { maxSeries?: number }): Promise<{
  dataflow: string;
  key: string;
  name?: string;
  description?: string;
  series: AbsSeries[];
  seriesCount: number;
  totalSeries: number;
  truncated: boolean;
  attribution: string;
  query: AbsDataQuery;
} & Partial<AbsStaleInfo>> {
  const agency = (q.agency || "ABS").trim().toUpperCase();
  const flow = q.dataflow.trim().toUpperCase();
  if (!/^[A-Z0-9_]+$/.test(flow)) throw new AbsError("Invalid dataflow id", 400);
  const key = (q.key || "all").trim() || "all";
  if (!/^[A-Za-z0-9_.*+\-]+$/.test(key) && key !== "all") {
    throw new AbsError("Invalid series key", 400);
  }
  const maxSeries = Math.min(Math.max(q.maxSeries ?? 50, 1), 200);

  const version = q.version ? `,${q.version}` : "";
  const params = new URLSearchParams({ format: "jsondata" });
  if (q.startPeriod) params.set("startPeriod", q.startPeriod);
  if (q.endPeriod) params.set("endPeriod", q.endPeriod);

  const path = `/data/${agency},${flow}${version}/${encodeURIComponent(key)}?${params}`;
  let failure: AbsError | null = null;
  let text: string | null = null;
  try {
    const res = await absFetch(path, "application/json");
    if (res.status === 404) throw new AbsError("No ABS data matches that query", 404);
    if (res.status === 400) throw new AbsError("ABS rejected the query (check key / periods)", 400);
    if (!res.ok) {
      console.error("abs data failed", res.status);
      failure = new AbsError("ABS Data API temporarily unavailable", 503);
    } else {
      text = await res.text().catch(() => {
        failure = new AbsError("ABS Data API temporarily unavailable", 503);
        return null;
      });
    }
  } catch (e) {
    if (e instanceof AbsError && e.status !== 503) throw e;
    failure = new AbsError("ABS Data API temporarily unavailable", 503);
  }
  let stale: AbsStaleInfo | null = null;
  if (failure || text === null) {
    const cached = await loadLastGood("data", path);
    if (!cached) throw failure ?? new AbsError("ABS Data API temporarily unavailable", 503);
    text = cached.text;
    stale = staleInfo(cached.storedAt);
  }
  const freshText = stale ? null : text;
  let d: {
    data?: {
      dataSets?: {
        series?: Record<string, { observations?: Record<string, (number | null)[]> }>;
      }[];
      // SDMX-JSON 1.0 uses `structure`; older ABS responses used `structures[]`.
      structure?: AbsStructure;
      structures?: AbsStructure[];
    };
  };
  try {
    d = text ? JSON.parse(text) : {};
  } catch {
    if (!stale) {
      const cached = await loadLastGood("data", path);
      if (cached) {
        try {
          d = cached.text ? JSON.parse(cached.text) : {};
          stale = staleInfo(cached.storedAt);
        } catch {
          throw new AbsError("ABS Data API returned an unreadable response", 503);
        }
      } else {
        throw new AbsError("ABS Data API returned an unreadable response", 503);
      }
    } else {
      throw new AbsError("ABS Data API returned an unreadable response", 503);
    }
  }
  if (freshText !== null && !stale) await saveLastGood("data", path, freshText);

  const structure = d.data?.structure || d.data?.structures?.[0];
  const name = structure?.name || structure?.names?.en;
  const description = structure?.description || structure?.descriptions?.en;
  const seriesDims = [...(structure?.dimensions?.series || [])].sort(
    (a, b) => (a.keyPosition ?? 0) - (b.keyPosition ?? 0),
  );
  const obsDims = structure?.dimensions?.observation || [];
  const timeValues = obsDims.find((x) => x.id === "TIME_PERIOD" || x.id === "TIME")?.values || [];

  const ds = d.data?.dataSets?.[0];
  const rawSeries = Object.entries(ds?.series || {});
  const totalSeries = rawSeries.length;
  const series: AbsSeries[] = [];

  for (const [skey, sbody] of rawSeries.slice(0, maxSeries)) {
    const parts = skey.split(":");
    const dimensions: Record<string, { id: string; name?: string }> = {};
    const keyIds: string[] = [];
    seriesDims.forEach((dim, i) => {
      const val = dim.values?.[Number(parts[i])];
      if (val) {
        dimensions[dim.id] = { id: val.id, name: val.name || val.names?.en };
        keyIds.push(val.id);
      }
    });

    const obs: (AbsObservation & { start?: string })[] = [];
    for (const [oi, arr] of Object.entries(sbody.observations || {})) {
      const t = timeValues[Number(oi)];
      obs.push({
        period: t?.id || t?.name || oi,
        value: Array.isArray(arr) ? (arr[0] as number | null) : null,
        start: t?.start,
      });
    }
    obs.sort(comparePeriods);
    const observations: AbsObservation[] = obs.map(({ period, value }) => ({ period, value }));

    series.push({
      key: keyIds.length === seriesDims.length && keyIds.length ? keyIds.join(".") : skey,
      dimensions,
      observations,
    });
  }

  return {
    dataflow: flow,
    key,
    name,
    description,
    series,
    seriesCount: series.length,
    totalSeries,
    truncated: totalSeries > series.length,
    attribution:
      "Source: Australian Bureau of Statistics (ABS) Data API — data.api.abs.gov.au. Licensed under Creative Commons Attribution 4.0 International.",
    query: { dataflow: flow, key, startPeriod: q.startPeriod, endPeriod: q.endPeriod },
    ...(stale ?? {}),
  };
}

/**
 * Convenience: headline All groups CPI, Australia, quarterly index.
 * Default key 1.10001.10.50.Q is the common ABS CPI series used in docs examples.
 */
export async function getCpi(opts?: {
  startPeriod?: string;
  endPeriod?: string;
  key?: string;
}) {
  const startPeriod = opts?.startPeriod || "2015";
  const key = opts?.key || "1.10001.10.50.Q";
  const data = await getData({
    dataflow: "CPI",
    key,
    startPeriod,
    endPeriod: opts?.endPeriod,
  });

  const primary = data.series.find((x) => x.key === key) || data.series[0];
  const obs = primary?.observations || [];
  const latest = obs.length ? obs[obs.length - 1] : null;
  const prev = obs.length > 1 ? obs[obs.length - 2] : null;
  let qoq: number | null = null;
  let yoy: number | null = null;
  if (latest?.value != null && prev?.value != null && prev.value !== 0) {
    qoq = ((latest.value - prev.value) / prev.value) * 100;
  }
  if (latest?.value != null && obs.length >= 5) {
    const yearAgo = obs[obs.length - 5];
    if (yearAgo?.value != null && yearAgo.value !== 0) {
      yoy = ((latest.value - yearAgo.value) / yearAgo.value) * 100;
    }
  }

  return {
    indicator: "CPI",
    title: data.name || "Consumer Price Index (CPI)",
    description: data.description,
    seriesKey: key,
    latest,
    previous: prev,
    changeQoQPercent: qoq != null ? Math.round(qoq * 100) / 100 : null,
    changeYoYPercent: yoy != null ? Math.round(yoy * 100) / 100 : null,
    observations: obs,
    dimensions: primary?.dimensions || {},
    attribution: data.attribution,
    catalogue: "6401.0",
    ...(data.stale ? { stale: data.stale, cachedAt: data.cachedAt, notice: data.notice } : {}),
  };
}

/** Convenience: Wage Price Index if available with broad key. */
export async function getWpi(opts?: { startPeriod?: string; endPeriod?: string; key?: string }) {
  const data = await getData({
    dataflow: "WPI",
    key: opts?.key || "all",
    startPeriod: opts?.startPeriod || "2020",
    endPeriod: opts?.endPeriod,
  });
  return {
    indicator: "WPI",
    title: data.name || "Wage Price Index",
    seriesCount: data.seriesCount,
    series: data.series.slice(0, 20),
    attribution: data.attribution,
  };
}
