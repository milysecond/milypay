import type { Metadata } from "next";

/** Shared social card defaults for milypay.xyz pages. */
export const OG_IMAGE = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "Milypay" };
export const TWITTER_IMAGE = "/twitter-image.png";
export const X_HANDLE = "@1milysec";

/**
 * Fill in page-specific Open Graph + Twitter tags from a page's own title,
 * description and canonical path. Without this, pages that only set
 * title/description inherit the root layout's og:title and og:url
 * (https://milypay.xyz), so every shared link looks like the homepage.
 * Anything the page sets explicitly in `openGraph` / `twitter` wins.
 */
export function withSocial(meta: Metadata, opts: { type?: "website" | "article" } = {}): Metadata {
  const title = typeof meta.title === "string" ? meta.title : undefined;
  const description = meta.description ?? undefined;
  const canonical = meta.alternates?.canonical;
  const url = typeof canonical === "string" ? canonical : undefined;
  return {
    ...meta,
    openGraph: {
      title,
      description,
      url,
      siteName: "Milypay",
      locale: "en_AU",
      type: opts.type ?? "website",
      images: [OG_IMAGE],
      ...((meta.openGraph ?? {}) as object),
    } as Metadata["openGraph"],
    twitter: {
      card: "summary_large_image",
      title,
      description,
      site: X_HANDLE,
      creator: X_HANDLE,
      images: [TWITTER_IMAGE],
      ...((meta.twitter ?? {}) as object),
    } as Metadata["twitter"],
  };
}
