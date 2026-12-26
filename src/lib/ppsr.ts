// Australian personal property security-interest (PPSR) searches.
//
// Organisation grantor searches (ACN, ABN, ARBN, ARSN), serial-number searches
// (VIN, chassis number, boat HIN, aircraft serial) and security-interest
// registration-number lookups. Individual grantor searches are deliberately not
// offered (they require an authorised statutory purpose).
//
// Upstream: an env-configured JSON REST search API that accepts
//   POST {base}/ppsr/searches                                   -> { requestId, status }
//   GET  {base}/ppsr/searches/{id}                              -> { requestId, status, data }
//   GET  {base}/ppsr/searches/{id}/certificates/{certificate}   -> PDF
// with "Authorization: Bearer {key}".
//
// Config (Worker secrets / vars):
//   PPSR_API_URL          live base URL, including the version path
//   PPSR_API_KEY          live bearer key
//   PPSR_SANDBOX_API_URL  optional sandbox base URL (free demo host)
//   PPSR_SANDBOX_API_KEY  optional sandbox key (falls back to PPSR_API_KEY)
//   PPSR_SANDBOX          "true" treats PPSR_API_URL/PPSR_API_KEY as the sandbox
//   PPSR_TOKEN_SECRET     optional secret for buyer tokens (falls back to an API key)
//
// Nothing here returns supplier names to clients: upstream error text is never
// forwarded, and certificate links are rewritten to Milypay URLs.

import { isValidAbn, isValidAcn, normaliseAbn, normaliseAcn } from "./company-validate.ts";
/**
 * Paid price per search. Shared with the x402 payment gate (re-exported from src/lib/x402.ts) and
 * re-exported here so PPSR modules stay loadable by the node test runner.
 */
export { PPSR_SEARCH_PRICE } from "./ppsr-price.ts";


export const PPSR_TOKEN_TTL_SECONDS = 30 * 24 * 3600;

export type PpsrEnvironment = "live" | "sandbox";

export type OrganisationIdType = "acn" | "abn" | "arbn" | "arsn";
export type SerialType = "vin" | "chassis" | "hin" | "aircraft";

export type PpsrSearch =
  | { kind: "organisation"; idType: OrganisationIdType; number: string }
  | { kind: "serial"; serialType: SerialType; serial: string }
  | { kind: "registration"; registrationNumber: string };

export type Invalid = {
  ok: false;
  status: 400;
  body: { error: string; code: string; hint?: string; brand: "Milypay" };
};
export type Valid<T> = { ok: true; value: T };

function bad(error: string, code: string, hint?: string): Invalid {
  return {
    ok: false,
    status: 400,
    body: hint ? { error, code, hint, brand: "Milypay" } : { error, code, brand: "Milypay" },
  };
}

const INDIVIDUAL_KEYS = [
  "familyname",
  "family_name",
  "surname",
  "givennames",
  "given_names",
  "firstname",
  "dateofbirth",
  "date_of_birth",
  "dob",
  "individual",
  "authorisedpurpose",
];

const INDIVIDUAL_TYPES = new Set(["individual", "person", "grantor_individual"]);

/** Individual grantor searches are not offered. */
export function rejectsIndividual(params: URLSearchParams, body?: Record<string, unknown> | null): Invalid | null {
  const keys = new Set<string>();
  for (const k of params.keys()) keys.add(k.toLowerCase());
  if (body) for (const k of Object.keys(body)) keys.add(k.toLowerCase());
  const type = (params.get("type") || (typeof body?.type === "string" ? body.type : "") || "").toLowerCase();
  if (INDIVIDUAL_KEYS.some((k) => keys.has(k)) || INDIVIDUAL_TYPES.has(type)) {
    return bad(
      "Individual grantor searches are not offered. Search by organisation number (ACN, ABN, ARBN, ARSN), serial number, or registration number.",
      "individual_search_not_supported",
    );
  }
  return null;
}

function pick(
  params: URLSearchParams,
  body: Record<string, unknown> | null | undefined,
  keys: string[],
): string | null {
  for (const k of keys) {
    const v = params.get(k);
    if (v !== null && v.trim() !== "") return v;
  }
  if (body) {
    for (const k of keys) {
      const v = body[k];
      if (typeof v === "string" && v.trim() !== "") return v;
      if (typeof v === "number") return String(v);
    }
  }
  return null;
}

const ORG_TYPES: OrganisationIdType[] = ["acn", "abn", "arbn", "arsn"];

/** Organisation grantor search: exactly one of acn, abn, arbn, arsn (or type + number). */
export function validateOrganisationSearch(
  params: URLSearchParams,
  body?: Record<string, unknown> | null,
): Valid<PpsrSearch> | Invalid {
  const ind = rejectsIndividual(params, body);
  if (ind) return ind;

  const found: Array<{ idType: OrganisationIdType; raw: string }> = [];
  for (const t of ORG_TYPES) {
    const v = pick(params, body, [t, t.toUpperCase()]);
    if (v !== null) found.push({ idType: t, raw: v });
  }
  const typeRaw = (pick(params, body, ["type", "idType"]) || "").toLowerCase();
  const numberRaw = pick(params, body, ["number", "id"]);
  if (typeRaw || (numberRaw && found.length === 0)) {
    if (!ORG_TYPES.includes(typeRaw as OrganisationIdType)) {
      return bad("type must be one of acn, abn, arbn, arsn.", "invalid_type", "Example: ?type=acn&number=004028077");
    }
    if (!numberRaw) return bad("number is required with type.", "missing_number");
    found.push({ idType: typeRaw as OrganisationIdType, raw: numberRaw });
  }
  if (found.length === 0) {
    return bad("Provide one organisation number: acn, abn, arbn or arsn.", "missing_identifier", "Example: ?acn=004028077 or ?abn=49004028077");
  }
  if (found.length > 1) return bad("Provide only one organisation number per search.", "multiple_identifiers");

  const { idType, raw } = found[0]!;
  if (idType === "abn") {
    const abn = normaliseAbn(raw);
    if (!abn) return bad("ABN must be 11 digits (spaces allowed).", "invalid_abn", "Example: 49 004 028 077");
    if (!isValidAbn(abn)) return bad("ABN checksum is invalid.", "invalid_abn_checksum", "Check the number; you were not charged.");
    return { ok: true, value: { kind: "organisation", idType, number: abn } };
  }
  const n = normaliseAcn(raw);
  const label = idType.toUpperCase();
  if (!n) return bad(`${label} must be 9 digits (spaces allowed).`, `invalid_${idType}`, "Example: 004 028 077");
  if (!isValidAcn(n)) return bad(`${label} check digit is invalid.`, `invalid_${idType}_checksum`, "Check the number; you were not charged.");
  return { ok: true, value: { kind: "organisation", idType, number: n } };
}

const SERIAL_ALIASES: Record<string, SerialType> = {
  vin: "vin",
  chassis: "chassis",
  chassisnumber: "chassis",
  chassis_number: "chassis",
  hin: "hin",
  boat: "hin",
  aircraft: "aircraft",
  aircraftserial: "aircraft",
  aircraft_serial: "aircraft",
  officialnumber: "aircraft",
  official_number: "aircraft",
};

/** ISO 3779 VIN: 17 chars, A-Z and 0-9, excluding I, O and Q. */
export function normaliseVin(raw: string): string | null {
  const v = raw.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return null;
  return v;
}

/** Non-VIN serial: 1-25 letters, digits or hyphens. */
export function normaliseSerial(raw: string): string | null {
  const v = raw.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{0,24}$/.test(v)) return null;
  return v;
}

/** Boat HIN: 12-14 characters (e.g. AUABC12345D404). */
export function normaliseHin(raw: string): string | null {
  const v = raw.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{12,14}$/.test(v)) return null;
  return v;
}

export function validateSerialSearch(
  params: URLSearchParams,
  body?: Record<string, unknown> | null,
): Valid<PpsrSearch> | Invalid {
  const ind = rejectsIndividual(params, body);
  if (ind) return ind;

  const vin = pick(params, body, ["vin"]);
  const serial = pick(params, body, ["serial", "serialNumber", "serial_number", "chassis", "hin", "aircraft"]);
  const typeRaw = (pick(params, body, ["type", "serialType", "serialNumberType", "serial_number_type"]) || "").toLowerCase();

  if (vin && serial) return bad("Provide either vin or serial, not both.", "multiple_identifiers");

  if (vin) {
    if (typeRaw && SERIAL_ALIASES[typeRaw] !== "vin") {
      return bad("vin cannot be combined with a different serial type.", "invalid_serial_type");
    }
    const v = normaliseVin(vin);
    if (!v) {
      return bad(
        "VIN must be 17 characters (letters and digits; I, O and Q are not used).",
        "invalid_vin",
        "Example: 6FPAAAJGSWB123456. You were not charged.",
      );
    }
    return { ok: true, value: { kind: "serial", serialType: "vin", serial: v } };
  }

  if (!serial) {
    return bad(
      "Provide vin (17 characters) or serial with type=chassis|hin|aircraft.",
      "missing_identifier",
      "Example: ?vin=6FPAAAJGSWB123456 or ?serial=ABC12345&type=chassis",
    );
  }

  let serialType: SerialType | undefined = typeRaw ? SERIAL_ALIASES[typeRaw] : undefined;
  if (typeRaw && !serialType) return bad("type must be vin, chassis, hin or aircraft.", "invalid_serial_type");
  if (!serialType) {
    if (params.has("chassis") || body?.chassis) serialType = "chassis";
    else if (params.has("hin") || body?.hin) serialType = "hin";
    else if (params.has("aircraft") || body?.aircraft) serialType = "aircraft";
  }
  if (!serialType) return bad("type is required with serial: chassis, hin or aircraft.", "missing_serial_type");

  if (serialType === "vin") {
    const v = normaliseVin(serial);
    if (!v) return bad("VIN must be 17 characters (letters and digits; I, O and Q are not used).", "invalid_vin");
    return { ok: true, value: { kind: "serial", serialType: "vin", serial: v } };
  }
  if (serialType === "hin") {
    const h = normaliseHin(serial);
    if (!h) return bad("Boat HIN must be 12-14 letters or digits.", "invalid_hin", "Example: AUABC12345D404");
    return { ok: true, value: { kind: "serial", serialType, serial: h } };
  }
  const s = normaliseSerial(serial);
  if (!s) return bad("Serial number must be 1-25 letters, digits or hyphens.", "invalid_serial");
  return { ok: true, value: { kind: "serial", serialType, serial: s } };
}

/** Security-interest registration number: 15 digits, spaces allowed. */
export function normaliseRegistrationNumber(raw: string): string | null {
  const v = raw.replace(/[\s-]/g, "");
  if (!/^\d{15}$/.test(v)) return null;
  return v;
}

export function validateRegistrationLookup(
  params: URLSearchParams,
  body?: Record<string, unknown> | null,
): Valid<PpsrSearch> | Invalid {
  const ind = rejectsIndividual(params, body);
  if (ind) return ind;
  const raw = pick(params, body, ["number", "registrationNumber", "registration_number", "registration"]);
  if (!raw) {
    return bad("Provide the 15-digit registration number.", "missing_identifier", "Example: ?number=201905030000278");
  }
  const n = normaliseRegistrationNumber(raw);
  if (!n) return bad("Registration number must be 15 digits.", "invalid_registration_number", "Example: 201905030000278");
  return { ok: true, value: { kind: "registration", registrationNumber: n } };
}

export function searchLabel(s: PpsrSearch): string {
  if (s.kind === "organisation") return `${s.idType}:${s.number}`;
  if (s.kind === "serial") return `${s.serialType}:${s.serial}`;
  return `registration:${s.registrationNumber}`;
}

export function searchFromLabel(label: string): PpsrSearch | null {
  const i = label.indexOf(":");
  if (i < 0) return null;
  const t = label.slice(0, i);
  const v = label.slice(i + 1);
  if ((ORG_TYPES as string[]).includes(t)) return { kind: "organisation", idType: t as OrganisationIdType, number: v };
  if (["vin", "chassis", "hin", "aircraft"].includes(t)) return { kind: "serial", serialType: t as SerialType, serial: v };
  if (t === "registration") return { kind: "registration", registrationNumber: v };
  return null;
}

export function upstreamPayload(s: PpsrSearch): Record<string, string> {
  if (s.kind === "organisation") return { [s.idType]: s.number };
  if (s.kind === "registration") return { registrationNumber: s.registrationNumber };
  if (s.serialType === "vin") return { vin: s.serial };
  const map: Record<Exclude<SerialType, "vin">, string> = {
    chassis: "ChassisNumber",
    hin: "HIN",
    aircraft: "OfficialNumber",
  };
  return { serialNumber: s.serial, serialNumberType: map[s.serialType] };
}

// ---------------------------------------------------------------- config

export type Env = Record<string, string | undefined>;

function truthy(v: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((v || "").trim().toLowerCase());
}

/** Paid API host uses live credentials; every other host (demo site, localhost) uses the sandbox. */
export function ppsrEnvFromRequest(req: Request): PpsrEnvironment {
  const host = (req.headers.get("host") || "").toLowerCase();
  return host.startsWith("api.") ? "live" : "sandbox";
}

export function ppsrConfig(
  environment: PpsrEnvironment,
  env: Env = process.env as Env,
): { baseUrl: string; apiKey: string } | null {
  const trim = (v: string | undefined) => (v || "").trim().replace(/\/+$/, "");
  if (environment === "live") {
    // PPSR_SANDBOX=true means the primary credentials are sandbox-only; never bill them as live.
    if (truthy(env.PPSR_SANDBOX)) return null;
    const baseUrl = trim(env.PPSR_API_URL);
    const apiKey = (env.PPSR_API_KEY || "").trim();
    return baseUrl && apiKey ? { baseUrl, apiKey } : null;
  }
  const sbUrl = trim(env.PPSR_SANDBOX_API_URL);
  const sbKey = (env.PPSR_SANDBOX_API_KEY || env.PPSR_API_KEY || "").trim();
  if (sbUrl && sbKey) return { baseUrl: sbUrl, apiKey: sbKey };
  if (truthy(env.PPSR_SANDBOX)) {
    const baseUrl = trim(env.PPSR_API_URL);
    const apiKey = (env.PPSR_API_KEY || "").trim();
    return baseUrl && apiKey ? { baseUrl, apiKey } : null;
  }
  return null;
}

export function ppsrConfigured(environment: PpsrEnvironment, env?: Env): boolean {
  return ppsrConfig(environment, env) !== null;
}

// ---------------------------------------------------------------- upstream

export class PpsrUpstreamError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "PpsrUpstreamError";
    this.status = status;
    this.code = code;
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 15_000;

async function upstreamJson(
  cfg: { baseUrl: string; apiKey: string },
  method: "GET" | "POST",
  path: string,
  body: unknown,
  fetchImpl: FetchLike,
): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetchImpl(`${cfg.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PpsrUpstreamError(502, "upstream_error", "The security-interest search service did not respond.");
  }
  const text = await res.text().catch(() => "");
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    if (res.status === 404) throw new PpsrUpstreamError(404, "not_found", "Search not found.");
    if (res.status === 429) {
      throw new PpsrUpstreamError(503, "upstream_rate_limited", "The security-interest search service is busy.");
    }
    if (res.status === 401 || res.status === 402 || res.status === 403) {
      throw new PpsrUpstreamError(503, "upstream_unavailable", "The security-interest search service is unavailable.");
    }
    throw new PpsrUpstreamError(502, "upstream_error", "The security-interest search service returned an error.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new PpsrUpstreamError(
      502,
      "upstream_bad_response",
      "The security-interest search service returned an unexpected response.",
    );
  }
  return parsed as Record<string, unknown>;
}

export type UpstreamSearch = {
  requestId: string;
  status: "pending" | "completed" | "failed";
  data: Record<string, unknown> | null;
};

function readId(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return null;
}

export function normaliseStatus(raw: unknown): "pending" | "completed" | "failed" {
  const s = String(raw ?? "").toLowerCase();
  if (/complete|finish|done|success|ready/.test(s)) return "completed";
  if (/fail|error|reject|cancel/.test(s)) return "failed";
  return "pending";
}

function unwrap(raw: Record<string, unknown>): Record<string, unknown> {
  const nested = raw.response;
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? { ...raw, ...(nested as Record<string, unknown>) }
    : raw;
}

function toSearch(raw0: Record<string, unknown>, fallbackId?: string): UpstreamSearch {
  const raw = unwrap(raw0);
  const requestId = readId(raw.requestId ?? raw.id ?? raw.searchId) ?? fallbackId ?? "";
  const data =
    raw.data && typeof raw.data === "object" && !Array.isArray(raw.data) ? (raw.data as Record<string, unknown>) : null;
  let status = normaliseStatus(raw.status);
  // Some services omit status once results are present.
  if (raw.status == null && data) status = "completed";
  return { requestId, status, data };
}

export async function createSearch(
  cfg: { baseUrl: string; apiKey: string },
  search: PpsrSearch,
  fetchImpl: FetchLike = fetch,
): Promise<UpstreamSearch> {
  const raw = await upstreamJson(cfg, "POST", "/ppsr/searches", upstreamPayload(search), fetchImpl);
  const s = toSearch(raw);
  if (!s.requestId) {
    throw new PpsrUpstreamError(502, "upstream_bad_response", "The security-interest search service did not return a search id.");
  }
  return s;
}

export async function getSearch(
  cfg: { baseUrl: string; apiKey: string },
  requestId: string,
  fetchImpl: FetchLike = fetch,
): Promise<UpstreamSearch> {
  const raw = await upstreamJson(cfg, "GET", `/ppsr/searches/${encodeURIComponent(requestId)}`, undefined, fetchImpl);
  return toSearch(raw, requestId);
}

export async function fetchCertificate(
  cfg: { baseUrl: string; apiKey: string },
  requestId: string,
  certificateNumber: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ kind: "pdf"; bytes: ArrayBuffer } | { kind: "pending" }> {
  let res: Response;
  try {
    res = await fetchImpl(
      `${cfg.baseUrl}/ppsr/searches/${encodeURIComponent(requestId)}/certificates/${encodeURIComponent(certificateNumber)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: "application/pdf, application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
  } catch {
    throw new PpsrUpstreamError(502, "upstream_error", "The security-interest search service did not respond.");
  }
  if (res.status === 202) return { kind: "pending" };
  if (res.status === 404) throw new PpsrUpstreamError(404, "not_found", "Certificate not found.");
  if (!res.ok) throw new PpsrUpstreamError(502, "upstream_error", "The certificate could not be retrieved.");
  const bytes = await res.arrayBuffer();
  const head = new TextDecoder().decode(bytes.slice(0, 5));
  if (head !== "%PDF-") {
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("json")) return { kind: "pending" };
    throw new PpsrUpstreamError(502, "upstream_bad_response", "The certificate response was not a PDF.");
  }
  return { kind: "pdf", bytes };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Create a search and poll until it completes, fails, or the wait budget runs out. */
export async function runSearch(
  cfg: { baseUrl: string; apiKey: string },
  search: PpsrSearch,
  opts: { waitMs?: number; pollMs?: number; fetchImpl?: FetchLike } = {},
): Promise<UpstreamSearch> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const created = await createSearch(cfg, search, fetchImpl);
  if (created.status !== "pending") return created;
  const waitMs = opts.waitMs ?? 12_000;
  const pollMs = opts.pollMs ?? 1_500;
  const deadline = Date.now() + waitMs;
  let last = created;
  while (Date.now() < deadline) {
    await sleep(pollMs);
    try {
      last = await getSearch(cfg, created.requestId, fetchImpl);
    } catch (e) {
      // A transient poll failure should not lose an accepted search.
      if (e instanceof PpsrUpstreamError && e.status === 404) throw e;
      continue;
    }
    if (last.status !== "pending") return last;
  }
  return { ...last, status: "pending" };
}

// ---------------------------------------------------------------- response shaping

export type LinkContext = { searchId: string; token: string };

function certNumber(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return null;
}

export function certificatePath(searchId: string, certificateNumber: string, token: string): string {
  return `/au-ppsr/searches/${encodeURIComponent(searchId)}/certificates/${encodeURIComponent(certificateNumber)}?token=${encodeURIComponent(token)}`;
}

export function statusPath(searchId: string, token: string): string {
  return `/au-ppsr/searches/${encodeURIComponent(searchId)}?token=${encodeURIComponent(token)}`;
}

export function searchDescriptor(search: PpsrSearch): Record<string, unknown> {
  if (search.kind === "organisation") {
    return { kind: "organisation_grantor", identifierType: search.idType, identifier: search.number };
  }
  if (search.kind === "serial") return { kind: "serial_number", serialType: search.serialType, serial: search.serial };
  return { kind: "registration_number", registrationNumber: search.registrationNumber };
}

/** Public result body. Certificate links point at Milypay, never at the upstream. */
export function shapeResult(
  search: PpsrSearch | null,
  up: UpstreamSearch,
  links: LinkContext | null,
  environment: PpsrEnvironment,
): Record<string, unknown> {
  const data = up.data || {};
  const certsRaw = Array.isArray(data.certificates) ? (data.certificates as unknown[]) : [];
  const certificates = certsRaw
    .map((c) => (c && typeof c === "object" ? (c as Record<string, unknown>) : null))
    .filter((c): c is Record<string, unknown> => c !== null)
    .map((c) => {
      const num = certNumber(c.certificateNumber);
      const { downloadUrl: _drop, ...rest } = c;
      return {
        ...rest,
        certificateNumber: num,
        downloadUrl: num && links ? certificatePath(links.searchId, num, links.token) : null,
      };
    });
  const registrations = Array.isArray(data.registrations) ? data.registrations : [];
  const meta = data.search && typeof data.search === "object" ? (data.search as Record<string, unknown>) : null;
  const out: Record<string, unknown> = {
    brand: "Milypay",
    service: "au-ppsr",
    searchId: links?.searchId ?? null,
    status: up.status,
    search: search ? searchDescriptor(search) : null,
    resultCount:
      typeof meta?.resultCount === "number" ? meta.resultCount : up.status === "completed" ? registrations.length : null,
    searchNumber: meta?.ppsrSearchNumber ?? null,
    searchedAt: meta?.searchedAt ?? null,
    entity: data.entity ?? null,
    registrations,
    vehicleData: data.nevdisData ?? data.vehicleData ?? null,
    certificates,
    environment,
    source: "Australian personal property securities register",
  };
  if (environment === "sandbox") {
    out.notice = "SANDBOX: results come from the search provider's test environment and are not live register data.";
  }
  if (up.status === "pending" && links) {
    out.statusUrl = statusPath(links.searchId, links.token);
    out.hint = "Search is still processing. Poll statusUrl every 3-5 seconds until status is completed.";
  }
  if (up.status === "failed") {
    out.error = "The security-interest search failed.";
    out.code = "search_failed";
  }
  if (links) {
    out.token = links.token;
  }
  return out;
}

// ---------------------------------------------------------------- buyer tokens

type TokenPayload = { x: string; k: string; e: number; env: PpsrEnvironment };

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function tokenSecret(env: Env = process.env as Env): string {
  return (env.PPSR_TOKEN_SECRET || env.PPSR_API_KEY || env.PPSR_SANDBOX_API_KEY || "").trim();
}

async function hmacKey(): Promise<CryptoKey | null> {
  const secret = tokenSecret();
  if (!secret) return null;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`milypay-ppsr:v1:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSearchToken(id: string, label: string, environment: PpsrEnvironment) {
  const key = await hmacKey();
  if (!key) return null;
  const payload: TokenPayload = {
    x: id,
    k: label,
    e: Math.floor(Date.now() / 1000) + PPSR_TOKEN_TTL_SECONDS,
    env: environment,
  };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return { token: `${body}.${b64url(sig)}`, expiresAt: new Date(payload.e * 1000).toISOString() };
}

export async function verifySearchToken(token: string, id: string): Promise<TokenPayload | null> {
  const [body, sig] = (token || "").split(".");
  if (!body || !sig) return null;
  const key = await hmacKey();
  if (!key) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", key, b64urlDecode(sig) as BufferSource, new TextEncoder().encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as TokenPayload;
    if (p.x !== id || p.e < Date.now() / 1000) return null;
    return p;
  } catch {
    return null;
  }
}

export function tokenFromRequest(req: Request): string {
  const url = new URL(req.url);
  return url.searchParams.get("token") || req.headers.get("x-search-token") || "";
}

export function isSafeId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}
