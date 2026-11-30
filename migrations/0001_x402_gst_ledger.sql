-- Per-call GST ledger for settled x402 payments.
-- One row per settled transaction. AUD-pegged stables are valued at par.
-- USD-pegged stables store the source amount plus the AUD FX rate used.
-- Amounts are decimal strings. aud_units and gst_units are scale 8 (1 = 1e-8 AUD).
-- GST is 1/11 of the GST-inclusive AUD amount (10% GST).
-- Apply this file to the ledger database before the worker writes rows.
-- See docs/x402-gst-ledger.md.

CREATE TABLE IF NOT EXISTS x402_gst_ledger (
  tx_hash TEXT PRIMARY KEY,
  payer TEXT NOT NULL,
  settled_at TEXT NOT NULL,
  network TEXT NOT NULL,
  scheme TEXT NOT NULL,
  source_asset TEXT NOT NULL,
  source_symbol TEXT NOT NULL,
  source_amount TEXT NOT NULL,
  aud_pegged INTEGER NOT NULL,
  fx_rate TEXT,
  fx_source TEXT,
  fx_as_of TEXT,
  aud_amount_inclusive TEXT,
  gst_component TEXT,
  aud_units TEXT,
  gst_units TEXT,
  gst_rate TEXT NOT NULL DEFAULT '1/11',
  price_basis TEXT NOT NULL DEFAULT 'gst_inclusive_aud',
  service TEXT NOT NULL,
  description TEXT NOT NULL,
  resource_url TEXT,
  fx_status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS x402_gst_ledger_settled_at ON x402_gst_ledger (settled_at);
CREATE INDEX IF NOT EXISTS x402_gst_ledger_payer_settled ON x402_gst_ledger (payer, settled_at);
