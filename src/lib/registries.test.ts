import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { isKnownSitePath, SITE_PAGE_PATHS } from "./site-paths.ts";

const ROOT = join(import.meta.dirname, "../..");

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function posix(path: string): string {
  return path.split(sep).join("/");
}

function generatedMcpPaths(): string[] {
  const source = readFileSync(join(ROOT, "src/lib/mcp-dispatch.generated.ts"), "utf8");
  return [...source.matchAll(/path: "([^"]+)"/g)].map((match) => match[1]);
}

function generatedMcpRoutes(): Array<{ re: RegExp; path: string }> {
  const source = readFileSync(join(ROOT, "src/lib/mcp-dispatch.generated.ts"), "utf8");
  return [...source.matchAll(/\{ re: \/(.+)\/, names: .* path: "([^"]+)" \}/g)].map((match) => ({
    re: new RegExp(match[1]),
    path: match[2],
  }));
}

function matchGenerated(pathname: string): string | null {
  for (const route of generatedMcpRoutes()) {
    if (route.re.test(pathname)) return route.path;
  }
  return null;
}

describe("generated registries", () => {
  it("fails with a regenerate instruction when a generated file is stale", () => {
    const result = spawnSync(process.execPath, ["scripts/gen-registries.mjs", "--check"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(
      result.status,
      0,
      `${result.stderr || result.stdout}\nRun pnpm gen:registries after changing src/app pages or API GET routes.`,
    );
  });

  it("lists every App Router page so agent markdown/json requests do not 404", () => {
    const pages = walk(join(ROOT, "src/app"))
      .filter((file) => file.endsWith(`${sep}page.tsx`) || file.endsWith("/page.tsx"))
      .map((file) => {
        const rel = posix(relative(join(ROOT, "src/app"), file));
        if (rel === "page.tsx") return "/";
        return `/${rel.slice(0, -"/page.tsx".length)}`;
      })
      .sort();
    assert.deepEqual([...SITE_PAGE_PATHS].slice().sort(), pages);
    for (const path of pages) {
      assert.equal(
        isKnownSitePath(path),
        true,
        `${path} is a real page. Run pnpm gen:registries; do not paste it into src/middleware.ts.`,
      );
    }
    assert.equal(isKnownSitePath("/abn-lookup-api"), true);
    assert.equal(isKnownSitePath("/this-page-does-not-exist"), false);
  });

  it("registers every public GET API route for hosted MCP", () => {
    const registered = new Set(generatedMcpPaths());
    const missing: string[] = [];
    for (const file of walk(join(ROOT, "src/app/api"))) {
      if (!file.endsWith(`${sep}route.ts`) && !file.endsWith("/route.ts")) continue;
      const rel = posix(relative(join(ROOT, "src/app/api"), file));
      const apiPath = rel === "route.ts" ? "/api" : `/api/${rel.slice(0, -"/route.ts".length)}`;
      if (
        apiPath === "/api/mcp" ||
        apiPath.startsWith("/api/mcp/") ||
        apiPath === "/api/ops" ||
        apiPath.startsWith("/api/ops/") ||
        apiPath.startsWith("/api/markets/") ||
        apiPath.startsWith("/api/ring/") ||
        apiPath === "/api/gsc-verify" ||
        apiPath === "/api/contact" ||
        apiPath === "/api/[...path]"
      ) {
        assert.equal(
          registered.has(apiPath),
          false,
          `${apiPath} must stay off hosted MCP. Remove it from the generated table by keeping it on the denylist in scripts/gen-registries.mjs.`,
        );
        continue;
      }
      const source = readFileSync(file, "utf8");
      const hasGet =
        /export\s+(async\s+)?function\s+GET\b/.test(source) ||
        /export\s+const\s+GET\b/.test(source) ||
        /export\s*\{[^}]*\bGET\b/.test(source);
      if (!hasGet) continue;
      if (!registered.has(apiPath)) missing.push(apiPath);
    }
    assert.deepEqual(
      missing,
      [],
      `Hosted MCP is missing GET routes: ${missing.join(", ")}. Run pnpm gen:registries. Do not add rN imports to src/lib/mcp-dispatch.ts by hand.`,
    );
  });

  it("matches static API segments before dynamic siblings", () => {
    assert.equal(matchGenerated("/api/au-bsb/search"), "/api/au-bsb/search");
    assert.equal(matchGenerated("/api/au-bsb/012002"), "/api/au-bsb/[bsb]");
    assert.equal(matchGenerated("/api/au-company/acn/004085616/history"), "/api/au-company/acn/[acn]/history");
    assert.equal(matchGenerated("/api/au-property/due-diligence"), "/api/au-property/due-diligence");
    assert.equal(matchGenerated("/api/agent-card"), "/api/agent-card");
    assert.equal(matchGenerated("/api/mcp-server-card"), "/api/mcp-server-card");
    assert.equal(matchGenerated("/api/au-ppsr/sample"), "/api/au-ppsr/sample");
    assert.equal(
      matchGenerated("/api/au-ppsr/searches/abc/certificates/xyz"),
      "/api/au-ppsr/searches/[id]/certificates/[certificate]",
    );
    assert.equal(matchGenerated("/api/mcp"), null);
    assert.equal(matchGenerated("/api/ops/gst-ledger"), null);
  });
});

describe("public files", () => {
  it("rejects names that collide on case-insensitive filesystems", () => {
    const files = walk(join(ROOT, "public")).map((file) => posix(relative(join(ROOT, "public"), file)));
    const seen = new Map<string, string>();
    const collisions: string[] = [];
    for (const file of files) {
      const key = file.toLowerCase();
      const prev = seen.get(key);
      if (prev && prev !== file) collisions.push(`${prev} vs ${file}`);
      else seen.set(key, file);
    }
    assert.deepEqual(
      collisions,
      [],
      `public/ has case-colliding files: ${collisions.join("; ")}. Keep one file. Alias the other URL in src/middleware.ts. Do not add public/AGENTS.md beside public/agents.md.`,
    );
    assert.equal(
      files.some((file) => file === "AGENTS.md"),
      false,
      "Do not add public/AGENTS.md. /AGENTS.md is served from public/agents.md in middleware.",
    );
  });
});

describe("hosted MCP discovery rewrites", () => {
  it("keeps the well-known discovery aliases from main", () => {
    const source = readFileSync(join(ROOT, "src/lib/mcp-dispatch.ts"), "utf8");
    for (const alias of [
      "/.well-known/agent-card.json",
      "/.well-known/agent.json",
      "/.well-known/mcp/server-card.json",
      "/server.json",
      "/mcp/server-card",
    ]) {
      assert.match(
        source,
        new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        `${alias} must stay rewritten in dispatchDemoGet. Keep the alias from main; do not paste a new rN import.`,
      );
    }
  });
});

describe("middleware registry", () => {
  it("reads known site paths from the generated list", () => {
    const source = readFileSync(join(ROOT, "src/middleware.ts"), "utf8");
    assert.match(source, /isKnownSitePath/);
    assert.doesNotMatch(
      source,
      /const KNOWN_SITE = new Set/,
      "Do not restore a hand-written KNOWN_SITE set in middleware. Add the page under src/app and run pnpm gen:registries.",
    );
  });
});
