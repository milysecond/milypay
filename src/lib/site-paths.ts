/**
 * Paths middleware treats as real marketing-site URLs.
 * Page paths come from page.tsx files under src/app via pnpm gen:registries.
 * Doc aliases stay here because they are not App Router pages.
 */
import { SITE_PAGE_PATHS } from "./site-paths.generated.ts";

export { SITE_PAGE_PATHS };
export type { SitePagePath } from "./site-paths.generated";

export const SITE_DOC_PATHS = [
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
  "/mcp",
] as const;

export const KNOWN_SITE: ReadonlySet<string> = new Set([
  ...SITE_PAGE_PATHS,
  ...SITE_DOC_PATHS,
]);

export function isKnownSitePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return KNOWN_SITE.has(clean) || KNOWN_SITE.has(pathname);
}
