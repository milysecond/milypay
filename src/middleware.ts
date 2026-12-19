import { NextResponse, type NextRequest } from "next/server";
import {
  MD_404,
  markdownForPath,
  wantsJson,
  wantsMarkdown,
} from "@/lib/agent-markdown";

const CANONICAL_HOST = "milypay.xyz";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, PAYMENT-SIGNATURE, X-PAYMENT, payment-signature, X-Extract-Token, X-Payment-Rail, Spr-Tee, Spr-Tee-Enc, Spr-Tee-Ciphertext",
  "Access-Control-Expose-Headers":
    "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, payment-required, payment-response, x-payment-response, X-Milypay-Tx, X-Milypay-Rail, Spr-Tee, Spr-Tee-Enc, Spr-Tee-Ciphertext",
  "Access-Control-Max-Age": "86400",
};

const KNOWN_SITE = new Set([
  "/",
  "/about",
  "/company-data-api",
  "/proptech",
  "/privacy",
  "/terms",
  "/pricing",
  "/contact",
  "/docs",
  "/docs/ring",
  "/demo",
  "/quickstart",
  "/stables",
  "/protocols",
  "/lazorkit",
  "/fund",
  "/dashboard",
  "/pay",
  "/status",
  "/ops",
  "/mcp",
  "/agents.md",
  "/AGENTS.md",
  "/skill.md",
  "/llms.txt",
  "/llms-full.txt",
  "/openapi.json",
  "/openapi",
  "/sitemap.xml",
  "/robots.txt",
  "/manifest.webmanifest",
]);


/** Old vendor-named slugs; keep existing links working. */
function renamedSlug(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/asic-company-api") return "/company-data-api";
  const m = clean.match(/^(\/api)?\/au-asic-extract(\/.*)?$/);
  if (m) return `${m[1] || ""}/au-company-extract${m[2] || ""}`;
  return null;
}

function isPreviewHost(host: string) {
  return (
    host.endsWith(".workers.dev") ||
    host.endsWith(".pages.dev") ||
    host.includes("localhost") ||
    host.startsWith("127.0.0.1")
  );
}

/**
 * Content Signals (contentsignals.org): public Milypay pages and docs may be
 * indexed by search, used as input for AI answers, and used for AI training.
 */
const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";

function isDocsLike(pathname: string) {
  return (
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/ops") &&
    !pathname.startsWith("/_next/") &&
    // Static .md/.txt files are served by the assets layer, which adds the
    // header via public/_headers; adding it here too would duplicate it.
    !/\.(md|txt)$/i.test(pathname)
  );
}

function withContentSignal(res: NextResponse, pathname: string, host: string) {
  const apiHost = String(host) === `api.${CANONICAL_HOST}` || String(host).startsWith("api.");
  if (!apiHost && isDocsLike(pathname) && !res.headers.has("Content-Signal")) {
    res.headers.set("Content-Signal", CONTENT_SIGNAL);
  }
  return res;
}

function withVary(res: NextResponse) {
  const prev = res.headers.get("Vary");
  const parts = new Set(
    (prev || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  parts.add("Accept");
  res.headers.set("Vary", Array.from(parts).join(", "));
  return res;
}

function mdResponse(body: string, status = 200) {
  const res = new NextResponse(body, {
    status,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": status === 404 ? "no-store" : "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
  return withVary(res);
}

function jsonResponse(data: unknown, status = 200) {
  const res = NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": status >= 400 ? "no-store" : "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  });
  return withVary(res);
}

function isProbablyStatic(pathname: string) {
  return /\.(ico|png|jpg|jpeg|gif|webp|svg|woff2?|ttf|css|js|map|txt|xml|json|webmanifest)$/i.test(
    pathname,
  );
}

export async function middleware(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  const { pathname, search } = req.nextUrl;
  const proto =
    req.headers.get("x-forwarded-proto") ||
    req.nextUrl.protocol.replace(":", "") ||
    "https";
  const accept = req.headers.get("accept");
  const method = req.method.toUpperCase();

  // /AGENTS.md (exact uppercase) is an alias of the static /agents.md file.
  // Only one file is kept in public/ because the two names collide on
  // case-insensitive filesystems (macOS), which made /AGENTS.md 404.
  if ((method === "GET" || method === "HEAD") && (pathname === "/AGENTS.md" || pathname === "/AGENTS.md/")) {
    const assetUrl = new URL("/agents.md" + search, req.url);
    let asset: Response | null = null;
    try {
      asset = await fetch(assetUrl, { headers: { Accept: "text/markdown" } });
    } catch {
      asset = null;
    }
    if (asset && asset.ok) {
      const headers = new Headers({
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        "Access-Control-Allow-Origin": "*",
        "Content-Signal": CONTENT_SIGNAL,
      });
      const body = method === "HEAD" ? null : await asset.arrayBuffer();
      return withVary(new NextResponse(body, { status: 200, headers }));
    }
    const rewritten = NextResponse.rewrite(assetUrl);
    rewritten.headers.set("Content-Type", "text/markdown; charset=utf-8");
    return rewritten;
  }

  const renamed = renamedSlug(pathname);
  if (renamed) {
    const dest = new URL(`${proto}://${host}${renamed}${search}`);
    const redirect = NextResponse.redirect(dest, 301);
    const apiish =
      host === `api.${CANONICAL_HOST}` ||
      host.startsWith("api.") ||
      pathname.startsWith("/api/") ||
      renamed.startsWith("/api/") ||
      renamed.startsWith("/au-company-extract");
    if (apiish) {
      for (const [k, v] of Object.entries(CORS)) redirect.headers.set(k, v);
    }
    return withContentSignal(withVary(redirect), pathname, host);
  }

  // Preview / workers.dev
  if (isPreviewHost(host) && !host.includes("localhost") && !host.startsWith("127.")) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (pathname.startsWith("/api/")) {
      for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
    }
    return withContentSignal(withVary(res), pathname, host);
  }

  const isApiHost = host === `api.${CANONICAL_HOST}` || String(host).startsWith("api.");
  if (isApiHost || pathname.startsWith("/api/")) {
    if (proto === "http" && !isPreviewHost(host)) {
      return withContentSignal(NextResponse.redirect(new URL(`https://${host}${pathname}${search}`), 301), pathname, host);
    }
    if (method === "OPTIONS") {
      return withContentSignal(new NextResponse(null, { status: 204, headers: CORS }), pathname, host);
    }

    // JSON 404 for unknown API-looking paths is handled by catch-all route;
    // still add CORS + Vary on the way through.
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
    return withContentSignal(withVary(res), pathname, host);
  }

  if (proto === "http" && !isPreviewHost(host)) {
    return withContentSignal(NextResponse.redirect(new URL(`https://${host}${pathname}${search}`), 301), pathname, host);
  }

  if (host === `www.${CANONICAL_HOST}`) {
    return withContentSignal(NextResponse.redirect(
      new URL(`https://${CANONICAL_HOST}${pathname}${search}`),
      301,
    ), pathname, host);
  }

  // --- Agent content negotiation (marketing host) ---
  if (method === "GET" || method === "HEAD") {
    const md = wantsMarkdown(accept);
    const json = wantsJson(accept) && !accept?.includes("text/html");

    // Known markdown pages
    if (md) {
      const body = markdownForPath(pathname);
      if (body) return withContentSignal(mdResponse(body, 200), pathname, host);
    }

    // Unknown path: agent-friendly 404 (skip next internals & real static)
    const clean = pathname.replace(/\/+$/, "") || "/";
    const known =
      KNOWN_SITE.has(clean) ||
      KNOWN_SITE.has(pathname) ||
      pathname.startsWith("/.well-known/") ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/_next/") ||
      isProbablyStatic(pathname);

    if (!known && !pathname.startsWith("/api/")) {
      if (md) return withContentSignal(mdResponse(MD_404, 404), pathname, host);
      if (json) {
        return withContentSignal(jsonResponse(
          {
            error: "Not Found",
            code: "not_found",
            brand: "Milypay",
            message: "This path does not exist on milypay.xyz",
            resolution:
              "See https://milypay.xyz/agents.md, https://milypay.xyz/openapi.json, https://milypay.xyz/sitemap.xml",
            docs: "https://milypay.xyz/agents.md",
            openapi: "https://milypay.xyz/openapi.json",
            x402: "https://milypay.xyz/.well-known/x402",
          },
          404,
        ), pathname, host);
      }
      // HTML 404 still via not-found.tsx when Next resolves; for hard 404 with body
      // we only force when Accept prefers non-HTML
    }
  }

  const res = NextResponse.next();
  return withContentSignal(withVary(res), pathname, host);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|fonts/).*)"],
};
