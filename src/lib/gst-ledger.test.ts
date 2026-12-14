import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FxQuote } from "./fx-aud.ts";
import {
  assetFxClass,
  gstInclusiveDescription,
  monthSummaryCsv,
  monthWindow,
  ledgerEnvConfigured,
  recordX402Payment,
  settlementPayer,
  settlementTime,
  settlementTxHash,
  summariseMonth,
  valuePayment,
  type GstLedgerRow,
  type LedgerStore,
} from "./gst-ledger.ts";

const PAYER = "7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";

function row(partial: Partial<GstLedgerRow> & Pick<GstLedgerRow, "txHash" | "audUnits" | "gstUnits" | "fxStatus">): GstLedgerRow {
  return {
    payer: PAYER,
    settledAt: "2026-11-15T01:02:03.000Z",
    network: "solana:mainnet",
    scheme: "exact",
    sourceAsset: "audm",
    sourceSymbol: "AUDM",
    sourceAmount: "0.002",
    audPegged: true,
    fxRate: "1",
    fxSource: "par",
    fxAsOf: null,
    audAmountInclusive: "0.002",
    gstComponent: "0.00018182",
    service: "/au-business/abn/55695484756",
    description: "ABN lookup",
    resourceUrl: null,
    ...partial,
  };
}

describe("GST valuation", () => {
  it("treats AUDM at par and takes one eleventh as GST", () => {
    const valued = valuePayment({ symbol: "AUDM", sourceAmount: "0.002" });
    assert.equal(valued.fxStatus, "par");
    assert.equal(valued.fxRate, "1");
    assert.equal(valued.audAmountInclusive, "0.002");
    assert.equal(valued.gstComponent, "0.00018182");
    assert.equal(assetFxClass("dAUD"), "aud");
  });

  it("converts USDC with the supplied AUD rate", () => {
    const fx: FxQuote = { audPerUnit: "1.53846154", source: "RBA F11.1 FXRUSD", asOf: "2026-11-27" };
    const valued = valuePayment({ symbol: "USDC", sourceAmount: "0.002", fx });
    assert.equal(valued.fxStatus, "quoted");
    assert.equal(valued.fxRate, "1.53846154");
    assert.equal(valued.fxSource, "RBA F11.1 FXRUSD");
    assert.equal(valued.audAmountInclusive, "0.00307692");
    assert.equal(valued.audPegged, false);
  });

  it("keeps a row pending when a USD rate is missing", () => {
    const valued = valuePayment({ symbol: "USDT", sourceAmount: "0.002", fx: null });
    assert.equal(valued.fxStatus, "pending");
    assert.equal(valued.audAmountInclusive, null);
    assert.equal(valued.gstComponent, null);
  });
});

describe("monthly batch", () => {
  it("uses one eleventh of the month total and groups by payer", () => {
    const rows = [0, 1, 2].map((i) =>
      row({
        txHash: `tx-${i}`,
        audUnits: "200000",
        gstUnits: "18182",
        fxStatus: "par",
        settledAt: `2026-11-0${i + 1}T00:00:00.000Z`,
      }),
    );
    rows.push(
      row({
        txHash: "pending",
        payer: "otherpayer111111111111111111111111111",
        audUnits: null,
        gstUnits: null,
        fxStatus: "pending",
        audAmountInclusive: null,
        gstComponent: null,
        sourceSymbol: "USDC",
        audPegged: false,
        fxRate: null,
        fxSource: null,
      }),
    );
    const summary = summariseMonth(rows, "2026-11");
    assert.equal(summary.calls, 4);
    assert.equal(summary.pendingFxCalls, 1);
    assert.equal(summary.audAmountInclusive, "0.006");
    assert.equal(summary.gstComponent, "0.00054545");
    assert.equal(summary.perCallGstSum, "0.00054546");
    assert.equal(summary.byPayer.length, 2);
    assert.equal(summary.byPayer[0]?.payer, PAYER);
    assert.equal(summary.byPayer[0]?.calls, 3);
    const csv = monthSummaryCsv(summary);
    assert.match(csv, /^month,payer,calls/);
    assert.match(csv, /TOTAL,4,1,0.006,0.00054545,0.00054546/);
  });

  it("rejects a bad month", () => {
    assert.equal(monthWindow("2026-13"), null);
    assert.equal(monthWindow("2026-11")?.start, "2026-11-01T00:00:00.000Z");
    assert.equal(monthWindow("2026-12")?.end, "2027-01-01T00:00:00.000Z");
  });
});

describe("settlement fields", () => {
  it("reads the transaction hash and the payer, not the fee payer", () => {
    const settlement = {
      success: true,
      transaction: "5".repeat(88),
      payer: PAYER,
      extra: { feePayer: "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww" },
    };
    assert.equal(settlementTxHash(settlement), "5".repeat(88));
    assert.equal(settlementPayer(settlement, { payload: { from: "0x" + "ab".repeat(20) } }), PAYER);
    assert.equal(
      settlementPayer({}, { accepted: { asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" }, payload: { authorization: { from: "0x" + "cd".repeat(20) } } }),
      "0x" + "cd".repeat(20),
    );
  });

  it("uses a block time when the settle body has one", () => {
    const when = settlementTime({ blockTime: 1_700_000_000 }, new Date("2026-01-01T00:00:00.000Z"));
    assert.equal(when.toISOString(), "2023-11-14T22:13:20.000Z");
  });
});

describe("ledger write", () => {
  it("inserts one valued row and ignores a second write of the same hash", async () => {
    const seen: GstLedgerRow[] = [];
    const store: LedgerStore = {
      async insert(row) {
        if (seen.some((existing) => existing.txHash === row.txHash)) return;
        seen.push(row);
      },
      async listSettledBetween() {
        return seen;
      },
    };
    const input = {
      txHash: "abc",
      payer: PAYER,
      settledAt: new Date("2026-11-02T03:04:05.000Z"),
      network: "solana:mainnet",
      scheme: "exact" as const,
      sourceAsset: "mint",
      sourceSymbol: "AUDM",
      sourceAmount: "0.002",
      service: "/au-company/acn/695484756",
      description: "Company lookup",
      resourceUrl: "https://api.milypay.xyz/au-company/acn/695484756",
    };
    await recordX402Payment(input, { store });
    await recordX402Payment(input, { store });
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.audAmountInclusive, "0.002");
    assert.equal(seen[0]?.gstComponent, "0.00018182");
    assert.equal(seen[0]?.fxRate, "1");
    assert.equal(seen[0]?.service, "/au-company/acn/695484756");
  });

  it("logs and returns when the ledger table is missing", async () => {
    const store: LedgerStore = {
      async insert() {
        throw new Error("no such table: x402_gst_ledger");
      },
      async listSettledBetween() {
        return [];
      },
    };
    await recordX402Payment(
      {
        txHash: "missing-table",
        payer: PAYER,
        settledAt: new Date("2026-11-02T03:04:05.000Z"),
        network: "solana:mainnet",
        scheme: "exact",
        sourceAsset: "mint",
        sourceSymbol: "AUDM",
        sourceAmount: "1.00",
        service: "/till",
        description: "Till sale",
        resourceUrl: null,
      },
      { store },
    );
  });

  it("logs and returns when the ledger env vars are missing", async () => {
    const keys = [
      "TURSO_LEDGER_URL",
      "TURSO_LEDGER_AUTH_TOKEN",
      "TURSO_DATABASE_URL",
      "TURSO_AUTH_TOKEN",
    ] as const;
    const saved = new Map<string, string | undefined>();
    for (const key of keys) saved.set(key, process.env[key]);
    try {
      for (const key of keys) delete process.env[key];
      assert.equal(ledgerEnvConfigured(), false);
      await recordX402Payment({
        txHash: "missing-env",
        payer: PAYER,
        settledAt: new Date("2026-11-02T03:04:05.000Z"),
        network: "solana:mainnet",
        scheme: "exact",
        sourceAsset: "mint",
        sourceSymbol: "AUDM",
        sourceAmount: "1.00",
        service: "/till",
        description: "Till sale",
        resourceUrl: null,
      });
    } finally {
      for (const key of keys) {
        const value = saved.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});

describe("price label", () => {
  it("marks a service description as AUD inclusive of GST once", () => {
    assert.equal(gstInclusiveDescription("ABN lookup"), "ABN lookup (AUD incl. GST)");
    assert.equal(gstInclusiveDescription("ABN lookup (AUD incl. GST)"), "ABN lookup (AUD incl. GST)");
  });
});
