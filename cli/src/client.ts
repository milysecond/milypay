import { createX402Client } from "x402-solana/client";
import { API_BASE, DEMO_BASE } from "./services.js";
import { loadWallet, type Wallet } from "./wallet.js";
import { USER_AGENT } from "./version.js";
import { ringPaidFetch } from "./ring.js";
import { choosePayNetwork, createBasePayFetch, loadEvmWallet } from "./evm.js";
import { annotateError } from "./errors.js";

export type HostMode = "auto" | "api" | "demo";

export type ClientOptions = {
  host: HostMode;
  baseUrl?: string;
  rpcUrl?: string;
  /** Max atomic units of the payment asset (default: 50_000_000 = 50 with 6dp). */
  maxAmount?: bigint;
  quiet?: boolean;
  /** Payment rail on the paid host. "ring" = Helius Rings private transfer (beta). */
  rail?: "x402" | "ring";
  /** Preferred ring asset (USDC | AUDD). */
  ringAsset?: string;
  /** x402 network to pay on: "solana" (default with a Solana key) or "base". */
  network?: string;
  /** Preferred Base asset (USDC | AUDM). */
  asset?: string;
};

export type FetchInit = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

function resolveBase(host: HostMode, hasPayer: boolean, override?: string): string {
  if (override) return override.replace(/\/$/, "");
  if (host === "api") return API_BASE;
  if (host === "demo") return DEMO_BASE;
  return hasPayer ? API_BASE : DEMO_BASE;
}

/** Demo marketing host serves the same handlers under /api/*. Paid API host is root paths. */
function withHostPath(base: string, path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (base === DEMO_BASE || (base.includes("milypay.xyz") && !base.includes("api.milypay.xyz"))) {
    if (p.startsWith("/api/") || p === "/api") return `${base}${p}`;
    return `${base}/api${p}`;
  }
  return `${base}${p}`;
}

function log(quiet: boolean | undefined, msg: string) {
  if (!quiet) process.stderr.write(msg + "\n");
}

function fundingHintFromBody(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  const funding = b.funding as {
    topUp?: { demoUi?: string; session?: string };
    moneygram?: { demoUi?: string; session?: string };
  } | undefined;
  const mg = funding?.topUp ?? funding?.moneygram;
  if (!mg) return "";
  return [
    "",
    "Underfunded? A sandbox top-up can add USDC (does not settle x402):",
    mg.demoUi ? `  UI:  ${mg.demoUi}` : "  UI:  https://milypay.xyz/fund",
    mg.session
      ? `  API: POST ${mg.session}  {"mode":"on-ramp"}`
      : "  API: POST /ramp/moneygram/session",
    "  CLI: milypay fund session",
  ].join("\n");
}

export async function milypayFetch(
  path: string,
  opts: ClientOptions = { host: "auto" },
  init: FetchInit = {},
): Promise<{ res: Response; base: string; paid: boolean }> {
  const solWallet: Wallet | null = loadWallet();
  const evmWallet = loadEvmWallet();
  const payNet = choosePayNetwork(Boolean(solWallet), Boolean(evmWallet), opts.network);
  if ((opts.network || process.env.MILYPAY_NETWORK) && !payNet && (solWallet || evmWallet)) {
    throw new Error(
      `No key for network ${opts.network || process.env.MILYPAY_NETWORK}. Base needs MILYPAY_EVM_PRIVATE_KEY; Solana needs MILYPAY_PRIVATE_KEY.`,
    );
  }
  const wallet = payNet === "solana" ? solWallet : null;
  const hasPayer = payNet !== null;
  let base = resolveBase(opts.host, hasPayer, opts.baseUrl);
  let url = path.startsWith("http") ? path : withHostPath(base, path);
  const method = (init.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    accept: "application/json",
    "user-agent": USER_AGENT,
    ...(init.headers || {}),
  };
  let body: string | undefined;
  if (init.body !== undefined && method !== "GET" && method !== "HEAD") {
    body = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
    if (!headers["content-type"] && !headers["Content-Type"]) {
      headers["content-type"] = "application/json";
    }
  }

  // Private Helius Rings rail (beta): always the paid host.
  if (opts.rail === "ring") {
    if (!opts.baseUrl) {
      base = API_BASE;
      url = path.startsWith("http") ? path : withHostPath(base, path);
    }
    log(opts.quiet, `→ ${method} ${url}  (paying privately, beta — confidential, not anonymous)`);
    const res = await ringPaidFetch(
      url,
      { method, headers, body },
      { asset: opts.ringAsset, maxAtomic: opts.maxAmount ?? BigInt(50_000_000), quiet: opts.quiet },
    );
    return { res, base, paid: true };
  }

  const paidHost = base.includes("api.milypay.xyz") || opts.host === "api" || Boolean(opts.baseUrl);

  // Paid path on Base (eip155:8453) with @x402/evm.
  if (payNet === "base" && evmWallet && paidHost) {
    log(
      opts.quiet,
      `→ ${method} ${url}  (paying on Base as ${evmWallet.address.slice(0, 6)}…${evmWallet.address.slice(-4)}, ${(opts.asset || process.env.MILYPAY_ASSET || "USDC").toUpperCase()})`,
    );
    const payFetch = createBasePayFetch(evmWallet, { asset: opts.asset });
    let res: Response;
    try {
      res = await payFetch(url, { method, headers, body });
    } catch (e) {
      throw annotateError(e, `Base x402 ${method} ${url}`);
    }
    return { res, base, paid: true };
  }

  // Paid path with x402 client (GET primarily; POST paid routes still work if client supports)
  if (wallet && (base.includes("api.milypay.xyz") || opts.host === "api" || Boolean(opts.baseUrl))) {
    log(
      opts.quiet,
      `→ ${method} ${url}  (paying as ${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)})`,
    );
    const client = createX402Client({
      wallet: {
        address: wallet.address,
        signTransaction: wallet.signTransaction,
      },
      network: "solana",
      rpcUrl:
        opts.rpcUrl ||
        process.env.SOLANA_RPC_URL ||
        process.env.HELIUS_RPC_URL ||
        "https://solana-rpc.publicnode.com",
      amount: opts.maxAmount ?? BigInt(50_000_000),
    });
    const res = await client.fetch(url, { method, headers, body });
    return { res, base, paid: true };
  }

  log(opts.quiet, `→ ${method} ${url}${hasPayer ? "" : "  (demo / free host)"}`);
  let res = await fetch(url, { method, headers, body });

  if (res.status === 402 && !hasPayer && opts.host === "auto" && base === API_BASE) {
    base = DEMO_BASE;
    url = withHostPath(base, path);
    log(opts.quiet, `402 Payment Required — retrying free demo host`);
    res = await fetch(url, { method, headers, body });
  }

  if (res.status === 402 && !hasPayer) {
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      /* keep */
    }
    const err = new Error(
      [
        "Payment required and no wallet configured.",
        "Set MILYPAY_PRIVATE_KEY (Solana base58 secret) or MILYPAY_EVM_PRIVATE_KEY (Base, 0x hex) to pay on api.milypay.xyz,",
        "or pass --demo to use the free rate-limited host.",
        fundingHintFromBody(parsed),
        text ? `Server: ${text.slice(0, 300)}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    throw err;
  }

  return { res, base, paid: false };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* keep text */
  }
  if (!res.ok) {
    const obj = typeof data === "object" && data ? (data as Record<string, unknown>) : null;
    const msg = obj && "error" in obj ? String(obj.error) : text.slice(0, 400);
    const paymentError =
      obj && typeof obj.paymentError === "string" && obj.paymentError.trim()
        ? obj.paymentError.trim()
        : "";
    const hint = fundingHintFromBody(data);
    const bits = [`HTTP ${res.status}: ${msg}`];
    if (paymentError && paymentError !== msg) bits.push(`Payment error: ${paymentError}`);
    if (hint) bits.push(hint);
    throw new Error(bits.join("\n"));
  }
  return data as T;
}

export async function getJson<T = unknown>(path: string, opts?: ClientOptions): Promise<T> {
  const { res } = await milypayFetch(path, opts);
  return parseJsonResponse<T>(res);
}

export async function postJson<T = unknown>(
  path: string,
  body?: unknown,
  opts?: ClientOptions,
): Promise<T> {
  const { res } = await milypayFetch(path, opts, { method: "POST", body: body ?? {} });
  return parseJsonResponse<T>(res);
}
