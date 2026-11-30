import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { withSocial } from "@/lib/seo";
import { SiteHeader, SiteFooter } from "@/components/site";
import { MD_TERMS } from "@/lib/terms";

export const metadata: Metadata = withSocial({
  title: "Terms of use — Milypay",
  description:
    "Terms of use for Milypay: paid calls, accuracy, acceptable use, and the open-data licence terms for Australian company and business-name data.",
  alternates: { canonical: "/terms" },
});

function blocks(md: string) {
  return md.split("\n\n").map((b) => b.trim()).filter(Boolean);
}

/** Inline **bold** and bare https:// links. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|https:\/\/[^\s),]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={k++} className="text-fg">{tok.slice(2, -2)}</strong>);
    else
      out.push(
        <a key={k++} href={tok} className="break-all underline underline-offset-4" rel="noopener noreferrer">
          {tok.replace(/^https:\/\//, "")}
        </a>,
      );
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function TermsPage() {
  return (
    <main className="flex-1">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-6 py-16">
        {blocks(MD_TERMS).map((block, i) => {
          if (block.startsWith("# "))
            return (
              <h1 key={i} className="font-display text-4xl tracking-tight md:text-5xl">
                {block.replace(/^#\s+/, "")}
              </h1>
            );
          if (block.startsWith("## ")) {
            const m = block.match(/^##\s+(.*?)(?:\s+\{#([a-z0-9-]+)\})?$/);
            return (
              <h2 key={i} id={m?.[2]} className="mt-12 scroll-mt-24 text-xl font-semibold tracking-tight">
                {m?.[1] ?? block}
              </h2>
            );
          }
          if (block.startsWith("### "))
            return (
              <h3 key={i} className="mt-8 text-lg font-semibold tracking-tight">
                {block.replace(/^###\s+/, "")}
              </h3>
            );
          if (block.startsWith("> "))
            return (
              <blockquote key={i} className="mt-4 border-l-2 border-brand-green pl-4 font-mono text-sm leading-relaxed text-muted">
                {block.replace(/^>\s+/, "")}
              </blockquote>
            );
          if (block.startsWith("- "))
            return (
              <ul key={i} className="mt-4 list-disc space-y-2 pl-5 text-muted">
                {block.split("\n").map((li, j) => (
                  <li key={j}>{inline(li.replace(/^-\s+/, ""))}</li>
                ))}
              </ul>
            );
          return (
            <p key={i} className="mt-4 text-base leading-relaxed text-muted">
              {inline(block)}
            </p>
          );
        })}
        <p className="mt-12 text-sm text-muted">
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy
          </Link>
          {" · "}
          <Link href="/contact" className="underline underline-offset-4">
            Contact
          </Link>
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
