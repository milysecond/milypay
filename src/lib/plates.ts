/**
 * Australian personalised / custom number plate availability (dependency-free).
 *
 * Safe to import from Next routes and from `node --test` (no path aliases, no
 * runtime deps). Upstream fetch, cache and clock are injectable for tests.
 *
 * Live adapters:
 *   VIC  VPlates combination checker (vplates.com.au). Same request the open
 *        source `vplates` npm package and the site's own checker use. The site
 *        sits behind a Cloudflare managed challenge; when it challenges us we
 *        return `upstream_blocked` (HTTP 502, so x402 never settles). We do NOT
 *        attempt to solve or evade the challenge.
 *   WA   Department of Transport WA "Optional Plates" quick check
 *        (online.transport.wa.gov.au, custom series). Public form, no login or
 *        captcha; one session per check (GET page, POST quick check).
 *
 * Not automated (see PLATE_STATES[*].blocker): NSW, QLD, SA, TAS, ACT, NT.
 *
 * Politeness: honest User-Agent with contact, per-state minimum spacing
 * between upstream calls, exponential backoff after blocks / 429 / 5xx, and
 * result caching (in-isolate + Workers Cache API) so repeat checks never hit
 * the state site.
 */

import type { AudPrice } from "./money.ts";
import { PRICE } from "./prices.ts";

export const PLATE_STATE_CODES = ["VIC", "NSW", "QLD", "SA", "WA", "TAS", "ACT", "NT"] as const;
export type PlateState = (typeof PLATE_STATE_CODES)[number];
export const PLATE_VEHICLE_TYPES = ["car", "motorcycle", "trailer"] as const;
export type PlateVehicleType = (typeof PLATE_VEHICLE_TYPES)[number];

export type PlateStatus =
  | "available"
  | "unavailable"
  | "invalid_format"
  | "unsupported"
  | "error";

export type PlateRules = {
  /** Min/max characters per vehicle type (after removing spaces/dots). */
  length: Partial<Record<PlateVehicleType, [number, number]>>;
  /** Must contain at least one letter. */
  requireLetter?: boolean;
  note: string;
};

export type PlateStateInfo = {
  code: PlateState;
  name: string;
  scheme: string;
  checker: string;
  support: "live" | "unsupported";
  /** Why a state is not automated (captcha, login, no checker, bot wall). */
  blocker?: string;
  rules: PlateRules;
};

export const PLATE_STATES: Record<PlateState, PlateStateInfo> = {
  VIC: {
    code: "VIC",
    name: "Victoria",
    scheme: "VPlates (custom plates)",
    checker: "https://vplates.com.au/create/check-combination",
    support: "live",
    rules: {
      length: { car: [2, 6], trailer: [2, 6], motorcycle: [2, 5] },
      note: "Letters and digits, 2-6 characters for cars (2-5 motorcycles). Final approval by VicRoads/VPlates.",
    },
  },
  WA: {
    code: "WA",
    name: "Western Australia",
    scheme: "PlatesWA custom series (Department of Transport WA quick check)",
    checker: "https://online.transport.wa.gov.au/webExternal/optionalplates/?type=custom",
    support: "live",
    rules: {
      length: { car: [1, 7], trailer: [1, 7], motorcycle: [1, 7] },
      requireLetter: true,
      note: "Custom series: 1-7 characters, cannot be numbers only. Subject to CEO approval.",
    },
  },
  NSW: {
    code: "NSW",
    name: "New South Wales",
    scheme: "myPlates",
    checker: "https://www.myplates.com.au/",
    support: "unsupported",
    blocker:
      "myplates.com.au sits behind Akamai bot protection that returns 403 'service temporarily unavailable' to cloud/datacenter clients; no public check API.",
    rules: { length: { car: [1, 6], motorcycle: [1, 5], trailer: [1, 6] }, note: "Up to 6 characters (car)." },
  },
  QLD: {
    code: "QLD",
    name: "Queensland",
    scheme: "Personalised Plates Queensland (PPQ)",
    checker: "https://www.ppq.com.au/",
    support: "unsupported",
    blocker:
      "ppq.com.au was offline for maintenance when checked (21 Nov 2026); no documented public check request could be verified.",
    rules: { length: { car: [1, 6], motorcycle: [1, 5], trailer: [1, 6] }, note: "Up to 6 characters (car)." },
  },
  SA: {
    code: "SA",
    name: "South Australia",
    scheme: "EzyPlates",
    checker: "https://ezyplates.sa.gov.au/",
    support: "unsupported",
    blocker:
      "ezyplates.sa.gov.au serves a Cloudflare managed challenge (JS/captcha) to non-browser clients.",
    rules: { length: { car: [1, 7], motorcycle: [1, 6], trailer: [1, 7] }, requireLetter: true, note: "Custom: 1-7 characters with at least one letter." },
  },
  TAS: {
    code: "TAS",
    name: "Tasmania",
    scheme: "TasPlates",
    checker: "https://www.tasplates.com/create-a-plate",
    support: "unsupported",
    blocker:
      "tasplates.com checks via a GraphQL query that requires a Google reCAPTCHA v3 token; arbitrary GraphQL is refused (403).",
    rules: { length: { car: [1, 6], motorcycle: [1, 5], trailer: [1, 6] }, note: "Up to 6 characters (7 for Prestige Plus)." },
  },
  ACT: {
    code: "ACT",
    name: "Australian Capital Territory",
    scheme: "Access Canberra",
    checker: "https://www.accesscanberra.act.gov.au/driving-transport-and-parking/numberplates/non-standard-numberplates",
    support: "unsupported",
    blocker: "No online availability checker; personalised plates are ordered in person at an Access Canberra Service Centre.",
    rules: { length: { car: [1, 6], motorcycle: [1, 5], trailer: [1, 6] }, note: "Personalised: 2 letters + 3 numbers; other custom types vary." },
  },
  NT: {
    code: "NT",
    name: "Northern Territory",
    scheme: "MVR Plates Online",
    checker: "https://mvr.nt.gov.au/PlatesOnline",
    support: "unsupported",
    blocker:
      "MVR Plates Online requires a reCAPTCHA ('confirm you are not a robot') before checking a combination; nt.gov.au also serves a Cloudflare challenge.",
    rules: { length: { car: [1, 7], motorcycle: [1, 5], trailer: [1, 5] }, note: "Up to 6 characters (7 on seven-digit plates)." },
  },
};

export const LIVE_PLATE_STATES: PlateState[] = PLATE_STATE_CODES.filter(
  (s) => PLATE_STATES[s].support === "live",
);

export const PLATE_PRICE_SINGLE: AudPrice = PRICE.platesCheck;
export const PLATE_PRICE_ALL: AudPrice = PRICE.platesCheckAll;

/** Characters people commonly type between plate characters (1·SOL, ONE SOL, ONE-SOL). */
export function normalizeCombination(raw: string): string {
  return raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[\s.\u00B7\u2022\u22C5\-_]/g, "");
}

export type FormatCheck = { ok: true } | { ok: false; reason: string };

export function checkFormat(
  state: PlateState,
  combination: string,
  vehicleType: PlateVehicleType,
): FormatCheck {
  const info = PLATE_STATES[state];
  if (!/^[A-Z0-9]+$/.test(combination)) {
    return { ok: false, reason: "Only letters A-Z and digits 0-9 are allowed." };
  }
  const range = info.rules.length[vehicleType] || info.rules.length.car || [2, 6];
  if (combination.length < range[0] || combination.length > range[1]) {
    return {
      ok: false,
      reason: `${state} ${vehicleType} plates take ${range[0]}-${range[1]} characters (got ${combination.length}).`,
    };
  }
  if (info.rules.requireLetter && !/[A-Z]/.test(combination)) {
    return { ok: false, reason: `${state} combinations need at least one letter.` };
  }
  return { ok: true };
}

export type PlateRequest = {
  combination: string;
  states: PlateState[];
  multi: boolean;
  vehicleType: PlateVehicleType;
};

export type PlateRequestCheck =
  | ({ ok: true } & PlateRequest)
  | { ok: false; status: 400 | 501; body: Record<string, unknown> };

const ERR_BASE = { brand: "Milypay", docs: "https://milypay.xyz/agents.md" } as const;

/**
 * Validate query params BEFORE the x402 gate, so bad input or an unsupported
 * state is rejected with 400/501 instead of a payment challenge.
 */
export function validatePlateRequest(params: URLSearchParams): PlateRequestCheck {
  const rawCombo = params.get("combination") ?? params.get("plate") ?? params.get("q") ?? "";
  const rawState = (params.get("state") || "VIC").trim().toUpperCase();
  const rawVehicle = (params.get("vehicleType") || params.get("vehicle") || "car").trim().toLowerCase();

  const combination = normalizeCombination(rawCombo);
  if (!combination) {
    return {
      ok: false,
      status: 400,
      body: { error: "Provide combination=<2-6 letters/digits>, e.g. ?combination=ONESOL&state=VIC", code: "bad_request", ...ERR_BASE },
    };
  }
  if (!(PLATE_VEHICLE_TYPES as readonly string[]).includes(rawVehicle)) {
    return {
      ok: false,
      status: 400,
      body: { error: `Unknown vehicleType '${rawVehicle}'. Use car, motorcycle or trailer.`, code: "bad_request", ...ERR_BASE },
    };
  }
  const vehicleType = rawVehicle as PlateVehicleType;

  if (rawState === "ALL" || rawState === "AU" || rawState === "*") {
    if (!/^[A-Z0-9]+$/.test(combination) || combination.length < 1 || combination.length > 7) {
      return {
        ok: false,
        status: 400,
        body: { error: "Combination must be 1-7 letters/digits.", code: "bad_request", combination, ...ERR_BASE },
      };
    }
    const anyValid = LIVE_PLATE_STATES.some((s) => checkFormat(s, combination, vehicleType).ok);
    if (!anyValid) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `'${combination}' is not a valid ${vehicleType} combination in any supported state (${LIVE_PLATE_STATES.join(", ")}).`,
          code: "bad_request",
          combination,
          rules: Object.fromEntries(LIVE_PLATE_STATES.map((s) => [s, PLATE_STATES[s].rules.note])),
          ...ERR_BASE,
        },
      };
    }
    return { ok: true, combination, states: [...PLATE_STATE_CODES], multi: true, vehicleType };
  }

  if (!(PLATE_STATE_CODES as readonly string[]).includes(rawState)) {
    return {
      ok: false,
      status: 400,
      body: {
        error: `Unknown state '${rawState}'. Use VIC, NSW, QLD, SA, WA, TAS, ACT, NT or ALL.`,
        code: "bad_request",
        ...ERR_BASE,
      },
    };
  }
  const state = rawState as PlateState;
  const info = PLATE_STATES[state];
  if (info.support !== "live") {
    return {
      ok: false,
      status: 501,
      body: {
        error: `${state} plate checks are not available on Milypay yet: ${info.blocker}`,
        code: "state_not_supported",
        state,
        checker: info.checker,
        supported: LIVE_PLATE_STATES,
        ...ERR_BASE,
      },
    };
  }
  const fmt = checkFormat(state, combination, vehicleType);
  if (!fmt.ok) {
    return {
      ok: false,
      status: 400,
      body: { error: fmt.reason, code: "bad_request", combination, state, rules: info.rules.note, ...ERR_BASE },
    };
  }
  return { ok: true, combination, states: [state], multi: false, vehicleType };
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type PlateResult = {
  combination: string;
  state: PlateState;
  vehicleType: PlateVehicleType;
  available: boolean | null;
  status: PlateStatus;
  source: string;
  checkedAt: string;
  cached: boolean;
  note?: string;
  error?: { code: UpstreamErrorCode; message: string; retryAfterSeconds?: number };
};

export type UpstreamErrorCode =
  | "upstream_blocked"
  | "upstream_rate_limited"
  | "upstream_backoff"
  | "upstream_error";

export class PlateUpstreamError extends Error {
  code: UpstreamErrorCode;
  retryAfterSeconds?: number;
  constructor(code: UpstreamErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type Verdict = { status: "available" | "unavailable" | "invalid_format"; note?: string };

// ---------------------------------------------------------------------------
// Upstream parsers (pure, unit-tested)
// ---------------------------------------------------------------------------

/** Cloudflare / bot-wall detection. Never try to solve the challenge. */
export function isBotChallenge(status: number, headers: Headers, body: string): boolean {
  if ((headers.get("cf-mitigated") || "").toLowerCase() === "challenge") return true;
  if (status === 403 || status === 503 || status === 429) {
    if (/Just a moment|_cf_chl_opt|challenge-platform|Attention Required|cf-browser-verification/i.test(body)) return true;
    if (/This service is temporarily unavailable|Access Denied|Reference #\d/i.test(body)) return true;
  }
  return false;
}

/**
 * VPlates combination check. Historic API (`/vplatesapi/checkcombo`, used by
 * the `vplates` npm package) returned `{ success: true }` when available. The
 * current checker page is parsed defensively: JSON first, then page text.
 */
export function parseVplates(body: string, contentType: string): Verdict | null {
  const text = body.trim();
  if (contentType.includes("json") || text.startsWith("{")) {
    try {
      const j = JSON.parse(text) as Record<string, unknown>;
      const data = (j.data && typeof j.data === "object" ? j.data : j) as Record<string, unknown>;
      for (const k of ["available", "isAvailable", "success"]) {
        if (typeof data[k] === "boolean") {
          return { status: data[k] ? "available" : "unavailable", note: typeof data.message === "string" ? data.message : undefined };
        }
      }
      if (typeof data.status === "string") {
        const s = data.status.toLowerCase();
        if (s.includes("unavailable") || s.includes("taken") || s.includes("not available")) return { status: "unavailable" };
        if (s.includes("invalid")) return { status: "invalid_format" };
        if (s.includes("available")) return { status: "available" };
      }
      return null;
    } catch {
      // fall through to text parsing
    }
  }
  const plain = text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (/\b(not available|unavailable|already (been )?(taken|allocated|sold)|is taken)\b/i.test(plain)) {
    return { status: "unavailable" };
  }
  if (/\b(invalid (combination|format)|not a valid combination|not allowed)\b/i.test(plain)) {
    return { status: "invalid_format" };
  }
  if (/\b(is available|combination is available|good news|available to (buy|purchase))\b/i.test(plain)) {
    return { status: "available" };
  }
  return null;
}

/** DoT WA Wicket quick-check response (XML ajax-response wrapping HTML). */
export function parseWaQuickCheck(body: string): Verdict | null {
  if (/reached the search limit/i.test(body) && !/class="(available|unavailable)Class"/.test(body)) {
    throw new PlateUpstreamError("upstream_rate_limited", "WA quick check search limit reached", 900);
  }
  const m = body.match(/<span class="([a-zA-Z]+)Class">([^<]*)<\/span>/);
  const restricted = body.match(/Restricted to ([^<"]{1,80})/i);
  const note = restricted ? `Restricted to ${restricted[1].trim()}` : undefined;
  if (m) {
    const cls = m[1].toLowerCase();
    const label = m[2].trim().toLowerCase();
    if (cls === "available" || label === "available") return { status: "available", note };
    if (cls === "unavailable" || label === "not available") return { status: "unavailable", note };
    if (label.includes("invalid")) return { status: "invalid_format", note };
  }
  return null;
}

/** Extract the Wicket ajax URL for the quick-check button from the WA page. */
export function waButtonUrl(html: string): string | null {
  const m = html.match(/"u":"(\.\/\?[^"]*checkForm-button1[^"]*)"/);
  return m ? m[1].replace(/&amp;/g, "&") : null;
}

/** Collect `name=value` pairs from Set-Cookie headers into a Cookie header. */
export function cookieHeader(headers: Headers, jar: Map<string, string>): string {
  const h = headers as Headers & { getSetCookie?: () => string[] };
  let lines: string[] = [];
  if (typeof h.getSetCookie === "function") lines = h.getSetCookie();
  else {
    const raw = headers.get("set-cookie");
    if (raw) lines = raw.split(/,(?=\s*[A-Za-z0-9_-]+=)/);
  }
  for (const line of lines) {
    const pair = line.split(";")[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return Array.from(jar, ([k, v]) => `${k}=${v}`).join("; ");
}

// ---------------------------------------------------------------------------
// Runtime: cache, spacing, backoff
// ---------------------------------------------------------------------------

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type PlateCache = {
  get(key: string): Promise<CachedVerdict | null>;
  put(key: string, value: CachedVerdict, ttlSeconds: number): Promise<void>;
};
export type CachedVerdict = Verdict & { checkedAt: string };

/** Taken plates rarely free up; available ones can be bought any minute. */
export const CACHE_TTL_SECONDS: Record<Verdict["status"], number> = {
  available: 30 * 60,
  unavailable: 12 * 60 * 60,
  invalid_format: 24 * 60 * 60,
};

export const PLATES_USER_AGENT =
  "Milypay-PlateCheck/1.0 (+https://milypay.xyz/agents.md; contact gm@milysec.com)";

/** Minimum gap between upstream calls per state, per isolate. */
export const MIN_SPACING_MS: Partial<Record<PlateState, number>> = { VIC: 1500, WA: 3000 };

export function memoryCache(max = 1000, now: () => number = Date.now): PlateCache {
  const m = new Map<string, { v: CachedVerdict; exp: number }>();
  return {
    async get(key) {
      const hit = m.get(key);
      if (!hit) return null;
      if (hit.exp <= now()) {
        m.delete(key);
        return null;
      }
      return hit.v;
    },
    async put(key, v, ttl) {
      if (m.size >= max) {
        const first = m.keys().next().value;
        if (first !== undefined) m.delete(first);
      }
      m.set(key, { v, exp: now() + ttl * 1000 });
    },
  };
}

type CacheStorageLike = { default?: { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> } };

/** Workers Cache API (per-colo) behind an in-isolate cache. No binding needed. */
export function workersCache(mem: PlateCache = memoryCache()): PlateCache {
  const store = (globalThis as unknown as { caches?: CacheStorageLike }).caches?.default;
  const url = (k: string) => `https://plates-cache.milypay.internal/${encodeURIComponent(k)}`;
  return {
    async get(key) {
      const hit = await mem.get(key);
      if (hit || !store) return hit;
      try {
        const res = await store.match(url(key));
        if (!res) return null;
        const v = (await res.json()) as CachedVerdict;
        await mem.put(key, v, 60);
        return v;
      } catch {
        return null;
      }
    },
    async put(key, v, ttl) {
      await mem.put(key, v, ttl);
      if (!store) return;
      try {
        await store.put(
          url(key),
          new Response(JSON.stringify(v), {
            headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` },
          }),
        );
      } catch {
        // cache is best effort
      }
    },
  };
}

type Backoff = { until: number; failures: number };

export type PlateRuntime = {
  fetch: FetchLike;
  cache: PlateCache;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  backoff: Map<PlateState, Backoff>;
  lastCall: Map<PlateState, number>;
  env: Record<string, string | undefined>;
};

export function defaultRuntime(): PlateRuntime {
  return {
    fetch: (input, init) => fetch(input, init),
    cache: workersCache(),
    now: Date.now,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    backoff: new Map(),
    lastCall: new Map(),
    env: typeof process !== "undefined" ? (process.env as Record<string, string | undefined>) : {},
  };
}

let shared: PlateRuntime | null = null;
export function sharedRuntime(): PlateRuntime {
  if (!shared) shared = defaultRuntime();
  return shared;
}

const BACKOFF_BASE_S = 60;
const BACKOFF_MAX_S = 30 * 60;

function noteFailure(rt: PlateRuntime, state: PlateState, minSeconds = 0): number {
  const prev = rt.backoff.get(state) || { until: 0, failures: 0 };
  const failures = prev.failures + 1;
  const secs = Math.max(minSeconds, Math.min(BACKOFF_MAX_S, BACKOFF_BASE_S * 2 ** (failures - 1)));
  rt.backoff.set(state, { until: rt.now() + secs * 1000, failures });
  return secs;
}

async function space(rt: PlateRuntime, state: PlateState) {
  const gap = MIN_SPACING_MS[state] ?? 1000;
  const last = rt.lastCall.get(state) ?? 0;
  const wait = last + gap - rt.now();
  rt.lastCall.set(state, Math.max(rt.now(), last + gap));
  if (wait > 0) await rt.sleep(Math.min(wait, 5000));
}

function baseHeaders(extra?: Record<string, string>): Record<string, string> {
  return { "User-Agent": PLATES_USER_AGENT, "Accept-Language": "en-AU,en;q=0.8", ...extra };
}

async function readText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

/** VIC: VPlates checker. Override with VPLATES_CHECK_URL ({combination}, {vehicleType}). */
export function vplatesUrl(combination: string, vehicleType: PlateVehicleType, env: Record<string, string | undefined> = {}): string {
  const tpl =
    env.VPLATES_CHECK_URL ||
    "https://vplates.com.au/create/check-combination?combination={combination}&vehicleType={vehicleType}";
  return tpl
    .replace("{combination}", encodeURIComponent(combination))
    .replace("{vehicleType}", encodeURIComponent(vehicleType));
}

async function checkVic(rt: PlateRuntime, combination: string, vehicleType: PlateVehicleType): Promise<Verdict> {
  const url = vplatesUrl(combination, vehicleType, rt.env);
  const res = await rt.fetch(url, {
    headers: baseHeaders({ Accept: "application/json, text/html;q=0.8", Referer: "https://vplates.com.au/" }),
    redirect: "follow",
  });
  const body = await readText(res);
  if (isBotChallenge(res.status, res.headers, body)) {
    throw new PlateUpstreamError("upstream_blocked", "vplates.com.au served a bot challenge (Cloudflare); not bypassed.");
  }
  if (res.status === 429) throw new PlateUpstreamError("upstream_rate_limited", "vplates.com.au rate limited the check");
  if (!res.ok) throw new PlateUpstreamError("upstream_error", `vplates.com.au returned HTTP ${res.status}`);
  const v = parseVplates(body, res.headers.get("content-type") || "");
  if (!v) throw new PlateUpstreamError("upstream_error", "Unrecognised vplates.com.au response");
  return v;
}

const WA_BASE = "https://online.transport.wa.gov.au/webExternal/optionalplates/";

async function checkWa(rt: PlateRuntime, combination: string): Promise<Verdict> {
  const jar = new Map<string, string>();
  // 1) open a fresh session (302 -> ?0&type=custom sets JSESSIONID + LB cookies)
  let url = `${WA_BASE}?type=custom`;
  let page: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    const cookie = Array.from(jar, ([k, v]) => `${k}=${v}`).join("; ");
    const res = await rt.fetch(url, {
      headers: baseHeaders({ Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) }),
      redirect: "manual",
    });
    cookieHeader(res.headers, jar);
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url).toString();
      continue;
    }
    page = res;
    break;
  }
  if (!page) throw new PlateUpstreamError("upstream_error", "WA checker redirect loop");
  const html = await readText(page);
  if (isBotChallenge(page.status, page.headers, html)) {
    throw new PlateUpstreamError("upstream_blocked", "WA checker served a bot challenge; not bypassed.");
  }
  if (!page.ok) throw new PlateUpstreamError("upstream_error", `WA checker returned HTTP ${page.status}`);
  const button = waButtonUrl(html);
  if (!button) throw new PlateUpstreamError("upstream_error", "WA checker page changed (quick-check form not found)");
  const pageUrl = url;
  const ajaxBase = new URL(pageUrl).search.replace(/^\?/, "") || "0&type=custom";

  // 2) quick check (same POST the page's "Check now" button sends)
  const form = new URLSearchParams();
  form.set("backgroundTable1:selection1", combination);
  form.set("backgroundTable2:selection2", "");
  form.set("backgroundTable3:selection3", "");
  form.set("prevSelection1", "");
  form.set("prevSelection2", "");
  form.set("prevSelection3", "");
  form.set("p::prefix", "");
  form.set("suffix", "");
  form.set("button1", "1");
  const res = await rt.fetch(new URL(button, pageUrl).toString(), {
    method: "POST",
    headers: baseHeaders({
      Accept: "text/xml, application/xml",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "Wicket-Ajax": "true",
      "Wicket-Ajax-BaseURL": `?${ajaxBase}`,
      "X-Requested-With": "XMLHttpRequest",
      Referer: pageUrl,
      Cookie: Array.from(jar, ([k, v]) => `${k}=${v}`).join("; "),
    }),
    body: form.toString(),
    redirect: "manual",
  });
  const xml = await readText(res);
  if (isBotChallenge(res.status, res.headers, xml)) {
    throw new PlateUpstreamError("upstream_blocked", "WA checker served a bot challenge; not bypassed.");
  }
  if (res.status === 429) throw new PlateUpstreamError("upstream_rate_limited", "WA checker rate limited the check");
  if (!res.ok) throw new PlateUpstreamError("upstream_error", `WA quick check returned HTTP ${res.status}`);
  const v = parseWaQuickCheck(xml);
  if (!v) throw new PlateUpstreamError("upstream_error", "Unrecognised WA quick-check response");
  return v;
}

const ADAPTERS: Partial<
  Record<PlateState, (rt: PlateRuntime, combination: string, vehicleType: PlateVehicleType) => Promise<Verdict>>
> = {
  VIC: checkVic,
  WA: (rt, combination) => checkWa(rt, combination),
};

function sourceFor(state: PlateState, combination: string, vehicleType: PlateVehicleType, env: Record<string, string | undefined>): string {
  if (state === "VIC") return vplatesUrl(combination, vehicleType, env);
  return PLATE_STATES[state].checker;
}

export function plateCacheKey(state: PlateState, vehicleType: PlateVehicleType, combination: string): string {
  // WA quick check is vehicle-agnostic (custom series)
  const vt = state === "WA" ? "any" : vehicleType;
  return `plates:v1:${state}:${vt}:${combination}`;
}

/** Check one state. Never throws: errors come back as status "error". */
export async function checkPlate(
  state: PlateState,
  combination: string,
  vehicleType: PlateVehicleType,
  rt: PlateRuntime = sharedRuntime(),
): Promise<PlateResult> {
  const info = PLATE_STATES[state];
  const source = sourceFor(state, combination, vehicleType, rt.env);
  const base = { combination, state, vehicleType, source };
  const adapter = ADAPTERS[state];
  if (info.support !== "live" || !adapter) {
    return { ...base, available: null, status: "unsupported", checkedAt: new Date(rt.now()).toISOString(), cached: false, note: info.blocker };
  }
  const fmt = checkFormat(state, combination, vehicleType);
  if (!fmt.ok) {
    return { ...base, available: null, status: "invalid_format", checkedAt: new Date(rt.now()).toISOString(), cached: false, note: fmt.reason };
  }

  const key = plateCacheKey(state, vehicleType, combination);
  const hit = await rt.cache.get(key);
  if (hit) {
    return {
      ...base,
      available: hit.status === "available" ? true : hit.status === "unavailable" ? false : null,
      status: hit.status,
      checkedAt: hit.checkedAt,
      cached: true,
      ...(hit.note ? { note: hit.note } : {}),
    };
  }

  const bo = rt.backoff.get(state);
  if (bo && bo.until > rt.now()) {
    const retry = Math.ceil((bo.until - rt.now()) / 1000);
    return {
      ...base,
      available: null,
      status: "error",
      checkedAt: new Date(rt.now()).toISOString(),
      cached: false,
      error: { code: "upstream_backoff", message: `${state} checker is cooling off after upstream errors`, retryAfterSeconds: retry },
    };
  }

  let verdict: Verdict | null = null;
  let lastErr: PlateUpstreamError | null = null;
  for (let attempt = 0; attempt < 2 && !verdict; attempt++) {
    try {
      await space(rt, state);
      verdict = await adapter(rt, combination, vehicleType);
    } catch (e) {
      lastErr =
        e instanceof PlateUpstreamError
          ? e
          : new PlateUpstreamError("upstream_error", e instanceof Error ? e.message : "upstream fetch failed");
      // Only retry transient errors; never hammer a bot wall or a rate limit.
      if (lastErr.code !== "upstream_error") break;
      await rt.sleep(400 + Math.floor(Math.random() * 400));
    }
  }

  const checkedAt = new Date(rt.now()).toISOString();
  if (!verdict) {
    const err = lastErr || new PlateUpstreamError("upstream_error", "upstream check failed");
    const retry = noteFailure(rt, state, err.retryAfterSeconds ?? 0);
    return {
      ...base,
      available: null,
      status: "error",
      checkedAt,
      cached: false,
      error: { code: err.code, message: err.message, retryAfterSeconds: retry },
    };
  }

  rt.backoff.delete(state);
  const stored: CachedVerdict = { ...verdict, checkedAt };
  await rt.cache.put(key, stored, CACHE_TTL_SECONDS[verdict.status]);
  return {
    ...base,
    available: verdict.status === "available" ? true : verdict.status === "unavailable" ? false : null,
    status: verdict.status,
    checkedAt,
    cached: false,
    ...(verdict.note ? { note: verdict.note } : {}),
  };
}

export type MultiStateResult = {
  combination: string;
  state: "ALL";
  vehicleType: PlateVehicleType;
  checkedAt: string;
  available: PlateState[];
  unavailable: PlateState[];
  invalidFormat: PlateState[];
  unsupported: PlateState[];
  errors: PlateState[];
  results: PlateResult[];
};

/** Fan out across every state (live ones are checked, the rest reported as unsupported). */
export async function checkAllStates(
  combination: string,
  vehicleType: PlateVehicleType,
  rt: PlateRuntime = sharedRuntime(),
): Promise<MultiStateResult> {
  const results = await Promise.all(PLATE_STATE_CODES.map((s) => checkPlate(s, combination, vehicleType, rt)));
  const pick = (st: PlateStatus) => results.filter((r) => r.status === st).map((r) => r.state);
  return {
    combination,
    state: "ALL",
    vehicleType,
    checkedAt: new Date(rt.now()).toISOString(),
    available: pick("available"),
    unavailable: pick("unavailable"),
    invalidFormat: pick("invalid_format"),
    unsupported: pick("unsupported"),
    errors: pick("error"),
    results,
  };
}

/** HTTP status for a single-state result: upstream failures are 502/503 so x402 never settles. */
export function httpStatusFor(r: PlateResult): number {
  if (r.status !== "error") return 200;
  return r.error?.code === "upstream_backoff" || r.error?.code === "upstream_rate_limited" ? 503 : 502;
}

/** ALL succeeds (and settles) only if at least one live state returned a verdict. */
export function httpStatusForAll(m: MultiStateResult): number {
  const answered = m.available.length + m.unavailable.length + m.invalidFormat.length;
  return answered > 0 ? 200 : 502;
}

/** Public support table for docs and the /au-plates catalogue. */
export function plateCatalogue() {
  return {
    service: "Milypay au-plates",
    description:
      "Australian personalised/custom number plate availability from each state's official checker. Availability is indicative and every plate is subject to the state's final approval.",
    endpoints: [
      { method: "GET", path: "/au-plates/check?combination={combination}&state={STATE}&vehicleType={car|motorcycle|trailer}", price: PLATE_PRICE_SINGLE },
      { method: "GET", path: "/au-plates/check?combination={combination}&state=ALL", price: PLATE_PRICE_ALL },
    ],
    states: PLATE_STATE_CODES.map((s) => {
      const i = PLATE_STATES[s];
      return { state: s, name: i.name, scheme: i.scheme, support: i.support, checker: i.checker, rules: i.rules.note, ...(i.blocker ? { blocker: i.blocker } : {}) };
    }),
    caching: {
      availableSeconds: CACHE_TTL_SECONDS.available,
      unavailableSeconds: CACHE_TTL_SECONDS.unavailable,
    },
    disclaimer:
      "Not affiliated with any state registry. A result of available does not reserve the plate; buy it from the official seller.",
  };
}
