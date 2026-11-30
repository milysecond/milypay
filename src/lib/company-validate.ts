// Input validation for the company-data routes. Runs before the payment gate, so bad
// input gets a 400 and never a 402. Pure module (unit-tested).

export function normaliseAcn(raw: string): string | null {
  const d = decodeURIComponent(raw || "").replace(/[\s-]/g, "");
  if (!/^\d{9}$/.test(d)) return null;
  return d;
}

/** ASIC ACN check digit: weights 8..1 over the first 8 digits, complement of sum mod 10. */
export function isValidAcn(acn: string): boolean {
  if (!/^\d{9}$/.test(acn)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(acn[i]) * (8 - i);
  return (10 - (sum % 10)) % 10 === Number(acn[8]);
}

export function normaliseAbn(raw: string): string | null {
  const d = decodeURIComponent(raw || "").replace(/[\s-]/g, "");
  if (!/^\d{11}$/.test(d)) return null;
  return d;
}

/** ATO ABN checksum: subtract 1 from the first digit, weight, sum mod 89 must be 0. */
export function isValidAbn(abn: string): boolean {
  if (!/^\d{11}$/.test(abn)) return false;
  const w = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += (Number(abn[i]) - (i === 0 ? 1 : 0)) * w[i];
  return sum % 89 === 0;
}

export type Invalid = { ok: false; status: 400; body: { error: string; code: string; hint?: string } };
export type Valid<T> = { ok: true; value: T };

export function validateAcn(raw: string): Valid<string> | Invalid {
  const acn = normaliseAcn(raw);
  if (!acn) return bad("ACN must be 9 digits (spaces allowed).", "invalid_acn", "Example: 004 028 077");
  if (!isValidAcn(acn)) return bad("ACN check digit is invalid.", "invalid_acn_checksum", "Check the number; you were not charged.");
  return { ok: true, value: acn };
}

export function validateAbn(raw: string): Valid<string> | Invalid {
  const abn = normaliseAbn(raw);
  if (!abn) return bad("ABN must be 11 digits (spaces allowed).", "invalid_abn", "Example: 49 004 028 077");
  if (!isValidAbn(abn)) return bad("ABN checksum is invalid.", "invalid_abn_checksum", "Check the number; you were not charged.");
  return { ok: true, value: abn };
}

// Very common register words make a full-text match scan millions of rows; drop them
// when the query has other tokens.
const STOP = new Set(["pty", "ltd", "limited", "proprietary", "the", "and", "of", "co", "company"]);

export function ftsExpr(q: string): string {
  let tokens = q
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  if (tokens.length === 0) return "";
  const meaningful = tokens.filter((t) => !STOP.has(t));
  if (meaningful.length) tokens = meaningful;
  return tokens
    .map((t, i) => (i === tokens.length - 1 && t.length >= 3 ? `"${t}"*` : `"${t}"`))
    .join(" AND ");
}

export function validateQuery(params: URLSearchParams, keys = ["q", "name"]): Valid<string> | Invalid {
  const raw = keys.map((k) => params.get(k)).find((v) => v !== null) ?? "";
  const q = raw.trim();
  if (!q) return bad(`Query is empty. Pass ?${keys[0]}=.`, "empty_query");
  if (q.length < 2) return bad("Query must be at least 2 characters.", "query_too_short");
  if (q.length > 120) return bad("Query must be at most 120 characters.", "query_too_long");
  if (!ftsExpr(q)) return bad("Query needs at least one letter or digit.", "invalid_query");
  return { ok: true, value: q };
}

export function validateLimit(params: URLSearchParams, def = 10, max = 25): number {
  const n = Number(params.get("limit") || def);
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 1), max) : def;
}

function bad(error: string, code: string, hint?: string): Invalid {
  return { ok: false, status: 400, body: hint ? { error, code, hint } : { error, code } };
}

