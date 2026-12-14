"use client";

import { Buffer } from "buffer";
if (typeof globalThis !== "undefined") {
  (globalThis as unknown as { Buffer?: typeof Buffer }).Buffer ||= Buffer;
}

import "@solana/wallet-adapter-react-ui/styles.css";
import { useEffect, useMemo, useState } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider, WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { createX402Client } from "x402-solana/client";
import { qrSvg } from "@/lib/qr-svg";
import { parseTillFields, tillPageUrl } from "@/lib/till-fields";

const RPC = "https://solana-rpc.publicnode.com";
/** 500 AUDM at 6 decimals. The shared demo client caps a sale at 1 token unit. */
const MAX_ATOMIC = BigInt(500_000_000);

export function TillClient({ enabled, venueDefault }: { enabled: boolean; venueDefault: string }) {
  if (!enabled) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="font-display text-3xl text-fg">Scan, pay in Australian stablecoin, done.</h1>
        <p className="mt-4 text-muted">Coming soon.</p>
      </main>
    );
  }
  return (
    <ConnectionProvider endpoint={RPC}>
      <WalletProvider wallets={[]} autoConnect>
        <WalletModalProvider>
          <TillScreen venueDefault={venueDefault} />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

function TillScreen({ venueDefault }: { venueDefault: string }) {
  const wallet = useWallet();
  const [paying, setPaying] = useState(false);
  const [origin, setOrigin] = useState("");
  const [amount, setAmount] = useState("");
  const [till, setTill] = useState("1");
  const [ref, setRef] = useState("");
  const [venue, setVenue] = useState(venueDefault);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    const parsed = parseTillFields(new URLSearchParams(window.location.search), { venueId: venueDefault });
    setOrigin(window.location.origin);
    if (!parsed.ok) return;
    setAmount(parsed.sale.amount);
    setTill(parsed.sale.till);
    setRef(parsed.sale.ref);
    setVenue(parsed.sale.venue);
    setPaying(true);
  }, [venueDefault]);

  const draft = useMemo(
    () => parseTillFields(new URLSearchParams({ amount, till, ref, venue }), { venueId: venueDefault }),
    [amount, till, ref, venue, venueDefault],
  );

  const pageUrl = useMemo(() => {
    if (!draft.ok || !origin) return "";
    return tillPageUrl(origin, draft.sale);
  }, [draft, origin]);

  const svg = pageUrl ? qrSvg(pageUrl) : "";

  async function pay() {
    if (!draft.ok) {
      setError(draft.error);
      return;
    }
    if (!wallet.connected || !wallet.publicKey || !wallet.signTransaction) {
      setError("Connect a Solana wallet first.");
      return;
    }
    setLoading(true);
    setError(null);
    setReceipt(null);
    try {
      const client = createX402Client({
        wallet: {
          address: wallet.publicKey.toString(),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          signTransaction: async (t: any) => await wallet.signTransaction!(t),
        },
        network: "solana",
        rpcUrl: RPC,
        amount: MAX_ATOMIC,
      });
      const payUrl = new URL("/api/till", window.location.origin);
      payUrl.searchParams.set("amount", draft.sale.amount);
      payUrl.searchParams.set("till", draft.sale.till);
      payUrl.searchParams.set("ref", draft.sale.ref);
      payUrl.searchParams.set("venue", draft.sale.venue);
      const res = await client.fetch(payUrl.toString());
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Payment was not accepted.");
        return;
      }
      setReceipt(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed or was rejected.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-12">
      <h1 className="font-display text-3xl text-fg">Scan, pay in Australian stablecoin, done.</h1>
      <p className="mt-3 text-muted">
        Scan with your phone camera, connect your Solana wallet, approve the amount in AUD, and get a receipt with the
        on-chain transaction.
      </p>
      <p className="mt-2 text-sm text-muted">Prices include GST.</p>

      {!paying && (
        <form
          className="mt-8 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.ok) setError(draft.error);
            else setError(null);
          }}
        >
          <label className="text-sm text-muted">
            Amount (AUD, incl. GST)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="12.50"
              className="mt-1 w-full rounded-md border border-border-brand bg-card px-4 py-3 text-fg outline-none focus:border-brand-green"
            />
          </label>
          <label className="text-sm text-muted">
            Till
            <input
              value={till}
              onChange={(e) => setTill(e.target.value)}
              className="mt-1 w-full rounded-md border border-border-brand bg-card px-4 py-3 text-fg outline-none focus:border-brand-green"
            />
          </label>
          <label className="text-sm text-muted">
            Reference
            <input
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              placeholder="table-4"
              className="mt-1 w-full rounded-md border border-border-brand bg-card px-4 py-3 text-fg outline-none focus:border-brand-green"
            />
          </label>
          <label className="text-sm text-muted">
            Venue
            <input
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="mt-1 w-full rounded-md border border-border-brand bg-card px-4 py-3 text-fg outline-none focus:border-brand-green"
            />
          </label>
        </form>
      )}

      {draft.ok && svg && (
        <div className="mt-8">
          <p className="text-sm text-muted">
            {draft.sale.amount} AUD incl. GST · till {draft.sale.till} · {draft.sale.ref}
          </p>
          {!paying && (
            <div
              className="mt-4 max-w-xs rounded-md bg-white p-3"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}
        </div>
      )}
      {!draft.ok && amount && <p className="mt-4 text-sm text-muted">{draft.error}</p>}

      {paying && draft.ok && (
        <div className="mt-8">
          <WalletMultiButton />
          <button
            type="button"
            onClick={pay}
            disabled={loading || !wallet.connected}
            className="btn-primary mt-4 disabled:opacity-40"
          >
            {loading ? "Paying…" : `Approve ${draft.sale.amount} AUD`}
          </button>
        </div>
      )}

      {error && <p className="mt-4 text-sm text-muted">{error}</p>}
      {receipt && (
        <div className="mt-6 rounded-md border border-border-brand bg-card p-4 text-sm">
          <p>Paid {String(receipt.amount)} AUD incl. GST ({String(receipt.gst)} GST).</p>
          <p className="mt-2 break-all text-muted">Transaction {String(receipt.txHash || "")}</p>
          <p className="mt-1 text-muted">{String(receipt.settledAt || "")}</p>
        </div>
      )}
    </main>
  );
}
