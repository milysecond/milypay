/** Format thrown values for the CLI and MCP, including undici/Node error.cause. */

type CauseLike = {
  name?: string;
  message?: string;
  code?: unknown;
  errno?: unknown;
  syscall?: unknown;
  hostname?: unknown;
  address?: unknown;
  port?: unknown;
  cause?: unknown;
};

function asCause(err: unknown): CauseLike | null {
  if (err && typeof err === "object") return err as CauseLike;
  return null;
}

function lineFor(err: unknown, depth: number): string {
  const prefix = depth === 0 ? "Error" : "  cause";
  if (err instanceof Error) {
    const extra = "code" in err && (err as CauseLike).code != null ? ` [${String((err as CauseLike).code)}]` : "";
    const label = err.name && err.name !== "Error" ? `${err.name}: ` : "";
    return `${prefix}: ${label}${err.message}${extra}`;
  }
  if (typeof err === "string") return `${prefix}: ${err}`;
  try {
    return `${prefix}: ${JSON.stringify(err)}`;
  } catch {
    return `${prefix}: ${String(err)}`;
  }
}

function netDetails(err: unknown): string | null {
  const c = asCause(err);
  if (!c) return null;
  const parts: string[] = [];
  for (const k of ["errno", "syscall", "hostname", "address", "port"] as const) {
    if (c[k] != null && c[k] !== "") parts.push(`${k}=${String(c[k])}`);
  }
  return parts.length ? `         ${parts.join(" ")}` : null;
}

function isFetchFailed(err: unknown): boolean {
  const c = asCause(err);
  return Boolean(c && (c.message === "fetch failed" || (c.name === "TypeError" && String(c.message).includes("fetch failed"))));
}

/**
 * Human-readable error, walking `error.cause` so undici "fetch failed" shows
 * the underlying syscall (ENOTFOUND, ECONNRESET, certificate errors, etc.).
 */
export function formatCliError(err: unknown): string {
  const lines: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = err;
  let depth = 0;
  let sawFetchFailed = false;
  while (current != null && depth < 8 && !seen.has(current)) {
    seen.add(current);
    if (isFetchFailed(current)) sawFetchFailed = true;
    lines.push(lineFor(current, depth));
    const details = netDetails(current);
    if (details) lines.push(details);
    const wrapped = asCause(current);
    current = wrapped && "cause" in wrapped ? wrapped.cause : undefined;
    depth++;
  }
  if (sawFetchFailed) {
    lines.push(
      "  This is a network failure, not an HTTP status. Typical targets are https://api.milypay.xyz or the Base RPC (https://mainnet.base.org, override with MILYPAY_BASE_RPC_URL).",
    );
  }
  return lines.join("\n");
}

/** Preserve the original error as `cause` and add context (which URL / rail failed). */
export function annotateError(err: unknown, context: string): Error {
  const message = err instanceof Error ? err.message : String(err);
  const out = new Error(`${context}: ${message}`, { cause: err });
  if (err instanceof Error && err.name) out.name = err.name;
  return out;
}
