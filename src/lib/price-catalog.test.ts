import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** Charged today, absent from the public manifest. Do not add a new route here. */
const UNPUBLISHED_ROUTES = new Set([
  "src/app/api/markets/[...path]/route.ts",
  "src/app/api/au-tracking/[id]/route.ts",
  "src/app/api/domains/doma/route.ts",
  "src/app/api/domains/doma/check/route.ts",
  "src/app/api/domains/doma/quote/route.ts",
  "src/app/api/domains/doma/order/route.ts",
  "src/app/api/domains/doma/register/route.ts",
  "src/app/api/domains/doma/contacts/init-email/route.ts",
  "src/app/api/domains/doma/contacts/complete-email/route.ts",
]);

/**
 * Route file may name an extra PRICE field the public row does not.
 * The purchase handler charges historical as well as current; the manifest row is the current price.
 */
const ROUTE_ONLY_TOKENS: Record<string, string[]> = {
  "src/app/api/au-company-extract/purchase/route.ts": ["PRICE.extractHistorical"],
};

/** OpenAPI lists these and the manifest does not. Do not add a new path here. */
const OPENAPI_ONLY = new Set([
  "/ramp/moneygram",
  "/ramp/moneygram/session",
  "/stats",
  "/status",
  "/au-company-extract",
  "/au-company-extract/status/{}",
  "/au-company-extract/extract/{}",
]);

/** Manifest names a second price that OpenAPI folds into the description. */
const MANIFEST_ONLY_TOKEN: Record<string, string[]> = {
  "/au-plates/check": ["PRICE.platesCheckAll"],
};

const SIDE_CATALOGUES = [
  "src/lib/openapi.ts",
  "src/lib/company-data.ts",
  "src/lib/checkify.ts",
  "src/lib/rides.ts",
  "src/lib/domains.ts",
  "src/lib/doma.ts",
  "src/lib/plates.ts",
  "src/app/api/au-company-extract/route.ts",
];

const HOW_TO_FIX =
  "Use the same PRICE field from src/lib/prices.ts in the route, src/app/api/x402-manifest/route.ts, and src/lib/openapi.ts. Do not add the path to an allowlist in src/lib/price-catalog.test.ts.";

type Seg = { wild: boolean; catchAll: boolean; text: string };

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else if (name === "route.ts") out.push(relative(root, abs));
  }
}

function routeSegments(rel: string): Seg[] {
  const body = rel.replace(/^src\/app\/api\//, "").replace(/\/route\.ts$/, "");
  if (!body) return [];
  return body.split("/").map((part) => {
    if (part.startsWith("[...") && part.endsWith("]")) return { wild: true, catchAll: true, text: part };
    if (part.startsWith("[") && part.endsWith("]")) return { wild: true, catchAll: false, text: part };
    return { wild: false, catchAll: false, text: part };
  });
}

function catalogSegments(path: string): Seg[] {
  const bare = path.split("?")[0].replace(/\{[^}]+\}/g, "{}");
  return bare
    .split("/")
    .filter(Boolean)
    .map((part) => ({ wild: part === "{}", catchAll: false, text: part }));
}

/** A `[param]` matches one segment. A static segment matches only that text. Next prefers a static file over a dynamic one. */
function canMatch(route: Seg[], catalog: Seg[]): boolean {
  let i = 0;
  let j = 0;
  while (i < route.length) {
    const part = route[i];
    if (part.catchAll) return i === route.length - 1 && j < catalog.length;
    if (j >= catalog.length) return false;
    const wanted = catalog[j];
    if (!part.wild && (wanted.wild || part.text !== wanted.text)) return false;
    i += 1;
    j += 1;
  }
  return j === catalog.length;
}

function specificity(route: Seg[]): number {
  return route.filter((part) => !part.wild).length;
}

function pattern(path: string): string {
  return (
    "/" +
    catalogSegments(path)
      .map((seg) => (seg.wild ? "{}" : seg.text))
      .join("/")
  );
}

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function aliases(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of text.matchAll(/(?:export\s+)?const\s+([A-Z0-9_]+)\s*(?::\s*AudPrice\s*)?=\s*(PRICE\.\w+|VARIABLE_PRICE)/g)) {
    map.set(match[1], match[2]);
  }
  return map;
}

function tokenOf(expr: string, alias: Map<string, string>): string | null {
  const price = /PRICE\.\w+|VARIABLE_PRICE/.exec(expr);
  if (price) return price[0];
  const name = /^[A-Z0-9_]+$/.exec(expr.trim());
  if (name && alias.has(name[0])) return alias.get(name[0]) ?? null;
  return null;
}

function catalogueEntries(text: string): Map<string, Set<string>> {
  const alias = aliases(text);
  const out = new Map<string, Set<string>>();
  const re = /path:\s*"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const start = match.index + match[0].length;
    const next = text.slice(start, start + 500);
    const stop = next.search(/\bpath:\s*"/);
    const window = stop === -1 ? next : next.slice(0, stop);
    const price = /price:\s*([^,\n]+)/.exec(window);
    if (!price) continue;
    const token = tokenOf(price[1], alias);
    if (!token) continue;
    const key = pattern(match[1]);
    const set = out.get(key) ?? new Set<string>();
    set.add(token);
    out.set(key, set);
  }
  return out;
}

function gateTokens(text: string): { tokens: Set<string>; dynamic: boolean } {
  const tokens = new Set<string>();
  let dynamic = false;
  const take = (expr: string) => {
    if (/\bchargeUsd\b/.test(expr)) dynamic = true;
    for (const token of expr.matchAll(/PRICE\.\w+|VARIABLE_PRICE/g)) tokens.add(token[0]);
    if (expr.trim() === "price") addDeclared(text, tokens);
  };
  for (const match of text.matchAll(/price\s*:\s*([^,\n]+)/g)) take(match[1]);
  if (/withX402\(/.test(text) && /\{\s*price\s*,/.test(text)) addDeclared(text, tokens);
  return { tokens, dynamic };
}

function addDeclared(text: string, tokens: Set<string>) {
  const decl = /(?:const|let)\s+price\s*=\s*([^;]+);/.exec(text);
  assert.ok(decl, "A withX402 price shorthand needs `const price = PRICE.…`. " + HOW_TO_FIX);
  for (const token of decl[1].matchAll(/PRICE\.\w+|VARIABLE_PRICE/g)) tokens.add(token[0]);
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) if (!b.has(item)) return false;
  return true;
}

describe("price catalogues", () => {
  const routes: string[] = [];
  walk(join(root, "src/app/api"), routes);
  const routeFiles = routes.filter((rel) => rel !== "src/app/api/[...path]/route.ts");
  const routeSegs = new Map(routeFiles.map((rel) => [rel, routeSegments(rel)]));
  const manifest = catalogueEntries(read("src/app/api/x402-manifest/route.ts"));

  function owns(rel: string, path: string): boolean {
    const segs = routeSegs.get(rel);
    const wanted = catalogSegments(path);
    if (!segs || !canMatch(segs, wanted)) return false;
    const score = specificity(segs);
    for (const other of routeFiles) {
      const candidate = routeSegs.get(other);
      if (!candidate || other === rel) continue;
      if (canMatch(candidate, wanted) && specificity(candidate) > score) return false;
    }
    return true;
  }

  it("charges each published route with the manifest's PRICE field", () => {
    const problems: string[] = [];
    for (const rel of routeFiles) {
      const text = read(rel);
      if (!text.includes("withX402(")) continue;
      const matched = new Set<string>();
      for (const [path, tokens] of manifest) {
        if (owns(rel, path)) {
          for (const token of tokens) matched.add(token);
        }
      }
      const gate = gateTokens(text);
      if (matched.size === 0) {
        if (!UNPUBLISHED_ROUTES.has(rel)) {
          problems.push(`${rel} is paid and is not in the manifest. ${HOW_TO_FIX}`);
        } else if (gate.tokens.size === 0 && !gate.dynamic) {
          problems.push(`${rel} has no PRICE field. ${HOW_TO_FIX}`);
        }
        continue;
      }
      if (UNPUBLISHED_ROUTES.has(rel)) {
        problems.push(`${rel} is in the unpublished list but the manifest now has a row. Remove it from UNPUBLISHED_ROUTES only after the prices match.`);
      }
      if (gate.dynamic) {
        if (!sameSet(matched, new Set(["VARIABLE_PRICE"]))) {
          problems.push(`${rel} charges a quote (chargeUsd) but the manifest says ${[...matched].join(", ")}. Advertise VARIABLE_PRICE. ${HOW_TO_FIX}`);
        }
        continue;
      }
      const allowedExtra = new Set(ROUTE_ONLY_TOKENS[rel] ?? []);
      for (const token of matched) {
        if (!gate.tokens.has(token)) problems.push(`${rel} does not charge ${token}, which the manifest advertises. ${HOW_TO_FIX}`);
      }
      for (const token of gate.tokens) {
        if (!matched.has(token) && !allowedExtra.has(token)) {
          problems.push(`${rel} charges ${token}, which the manifest does not advertise for this path. ${HOW_TO_FIX}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  it("gives every manifest path a route file", () => {
    const problems: string[] = [];
    for (const path of manifest.keys()) {
      const hit = routeFiles.some((rel) => owns(rel, path));
      if (!hit) problems.push(`${path} is in the manifest and matches no route.ts. ${HOW_TO_FIX}`);
    }
    assert.deepEqual(problems, []);
  });

  it("keeps OpenAPI and the manifest on the same paths and PRICE fields", () => {
    const openapi = catalogueEntries(read("src/lib/openapi.ts"));
    const problems: string[] = [];
    for (const path of manifest.keys()) {
      if (!openapi.has(path)) problems.push(`Manifest path ${path} is missing from src/lib/openapi.ts. ${HOW_TO_FIX}`);
    }
    for (const path of openapi.keys()) {
      if (!manifest.has(path) && !OPENAPI_ONLY.has(path)) {
        problems.push(`OpenAPI path ${path} is missing from the manifest. ${HOW_TO_FIX}`);
      }
    }
    for (const [path, tokens] of openapi) {
      const advertised = manifest.get(path);
      if (!advertised) continue;
      const extra = new Set(MANIFEST_ONLY_TOKEN[path] ?? []);
      for (const token of tokens) {
        if (!advertised.has(token)) problems.push(`OpenAPI ${path} uses ${token}; the manifest uses ${[...advertised].join(", ")}. ${HOW_TO_FIX}`);
      }
      for (const token of advertised) {
        if (!tokens.has(token) && !extra.has(token)) {
          problems.push(`Manifest ${path} uses ${token}; OpenAPI does not. ${HOW_TO_FIX}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  it("keeps the other catalogues on the manifest PRICE field", () => {
    const problems: string[] = [];
    for (const rel of SIDE_CATALOGUES) {
      if (rel === "src/lib/openapi.ts") continue;
      for (const [path, tokens] of catalogueEntries(read(rel))) {
        const advertised = manifest.get(path);
        if (!advertised) {
          if (!path.startsWith("/domains/doma")) {
            problems.push(`${rel} lists ${path}, which is not in the manifest. ${HOW_TO_FIX}`);
          }
          continue;
        }
        for (const token of tokens) {
          if (!advertised.has(token)) {
            problems.push(`${rel} lists ${path} as ${token}; the manifest uses ${[...advertised].join(", ")}. ${HOW_TO_FIX}`);
          }
        }
      }
    }
    assert.deepEqual(problems, []);
  });
});
