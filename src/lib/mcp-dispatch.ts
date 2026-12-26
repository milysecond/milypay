/**
 * In-process dispatch for the hosted MCP endpoint (/api/mcp).
 *
 * Calls the demo API route handlers directly instead of fetching this Worker
 * over HTTP (a Worker fetching its own origin fails at runtime). Requests are
 * built with the public demo host so the payment gate treats them as free demo
 * calls, exactly like GET https://milypay.xyz/api/... . Only read-only GET
 * handlers are reachable; ops, market-data, private-payment, and MCP routes are
 * not registered.
 *
 * The route table is generated from route.ts files under src/app/api. After adding a
 * GET handler, run `pnpm gen:registries`. Do not paste another import here.
 */
import { NextResponse } from "next/server";
import { DEMO_GET_ROUTES } from "@/lib/mcp-dispatch.generated";

const DEMO_ORIGIN = "https://milypay.xyz";

function notFound(path: string): Response {
  return NextResponse.json(
    {
      error: "Not Found",
      code: "not_found",
      brand: "Milypay",
      path,
      message: "No Milypay API route matches this path.",
      resolution: "List endpoints at https://milypay.xyz/openapi.json",
    },
    { status: 404 },
  );
}

export function matchDemoGet(pathname: string) {
  for (const route of DEMO_GET_ROUTES) {
    const m = route.re.exec(pathname);
    if (m) return { route, match: m };
  }
  return null;
}

/**
 * Resolve a demo path ("/api/..." or a rewritten discovery path) by invoking the
 * matching route handler in-process. Returns the handler's Response.
 */
export async function dispatchDemoGet(target: string, incoming: Request): Promise<Response> {
  const url = new URL(target, DEMO_ORIGIN);
  let pathname = url.pathname;
  if (pathname === "/.well-known/x402") pathname = "/api/x402-manifest";
  if (pathname === "/.well-known/api-catalog") pathname = "/api/api-catalog";
  if (pathname === "/.well-known/agent-card.json" || pathname === "/.well-known/agent.json") {
    pathname = "/api/agent-card";
  }
  if (
    pathname === "/.well-known/mcp/server-card.json" ||
    pathname === "/server.json" ||
    pathname === "/mcp/server-card"
  ) {
    pathname = "/api/mcp-server-card";
  }
  if (pathname === "/openapi.json" || pathname === "/openapi") pathname = "/api/openapi";

  const hit = matchDemoGet(pathname);
  if (!hit) return notFound(pathname);

  const { route, match } = hit;
  const params: Record<string, string> = {};
  route.names.forEach((n, idx) => {
    const raw = match[idx + 1];
    params[n] = route.catchAll ? raw : decodeURIComponent(raw);
  });
  const headers = new Headers({
    accept: "application/json",
    host: "milypay.xyz",
    "user-agent": "milypay-mcp-http",
  });
  for (const h of ["cf-connecting-ip", "x-forwarded-for"]) {
    const v = incoming.headers.get(h);
    if (v) headers.set(h, v);
  }
  const req = new Request(DEMO_ORIGIN + pathname + url.search, { method: "GET", headers });
  if (route.takesParams) {
    return route.handler(req, { params: Promise.resolve(params) });
  }
  return route.handler(req);
}
