# x402 GST ledger

Per-call record of settled x402 payments. The row is written in `writeGstLedger` inside `src/lib/x402.ts` after a successful settle on the exact scheme, and after a successful private-exact serve. Free demo calls are not recorded. A ledger failure is logged and does not void a payment that has already settled.

`docs/gst-stablecoin-payments.md` was not in the repository. A search of every local and remote branch, every commit, and GitHub code and commit search on 2026-11-30 still found no copy of that file. The columns follow the treatment named for that note: GST is recognised at the on-chain transfer, the consideration is valued in AUD, AUD-pegged stables are taken at par, USD-pegged stables keep the source amount and the FX rate, and a month can be batched into one summary per payer. The open items at the bottom are the questions that treatment still leaves for a tax agent. They are not a quote from a missing memo.

## Table

`x402_gst_ledger` in `migrations/0001_x402_gst_ledger.sql`.

| Column | Type | Meaning |
| --- | --- | --- |
| `tx_hash` | TEXT primary key | Settlement transaction hash. Retries of the same hash are ignored. |
| `payer` | TEXT | Payer account from the settle body, else the payment payload. `unknown` if neither is an account. |
| `settled_at` | TEXT | UTC timestamp of the transfer when the settle body carries one, otherwise the UTC time settlement was confirmed. |
| `network` | TEXT | Network id from the accepted requirement. |
| `scheme` | TEXT | `exact` or `private-exact`. |
| `source_asset` | TEXT | Token mint or contract address. |
| `source_symbol` | TEXT | `AUDD`, `AUDM`, `dAUD`, `USDC`, `USDT`, `USDC.e`, `pathUSD`, or `UNKNOWN`. |
| `source_amount` | TEXT | Human token amount paid. This is the catalogue price. |
| `aud_pegged` | INTEGER | `1` when the symbol is AUDD, AUDM, or dAUD. |
| `fx_rate` | TEXT, nullable | AUD per 1 source unit. `1` at par. Null while FX is pending. |
| `fx_source` | TEXT, nullable | `par`, or `RBA F11.1 FXRUSD` for USD-pegged assets. |
| `fx_as_of` | TEXT, nullable | Rate date `YYYY-MM-DD` for a quoted rate. |
| `aud_amount_inclusive` | TEXT, nullable | GST-inclusive AUD value. Null while FX is pending. |
| `gst_component` | TEXT, nullable | `aud_amount_inclusive / 11`, half-up at scale 8. |
| `aud_units` | TEXT, nullable | Same AUD amount as an integer at scale 8 (`100000000` = 1 AUD). |
| `gst_units` | TEXT, nullable | GST component as an integer at scale 8. |
| `gst_rate` | TEXT | `1/11`. |
| `price_basis` | TEXT | `gst_inclusive_aud`. |
| `service` | TEXT | Request path, with a leading `/api` removed. |
| `description` | TEXT | Route service description (endpoint or lookup). |
| `resource_url` | TEXT, nullable | Canonical paid URL for the call. |
| `fx_status` | TEXT | `par`, `quoted`, or `pending`. |
| `created_at` | TEXT | UTC time the row was inserted. |

AUD-pegged symbols use FX rate `1` and source `par`, so the AUD amount equals the source amount. USD-pegged symbols multiply the source amount by the latest Reserve Bank of Australia F11.1 `A$1=USD` rate, inverted to AUD per USD. If that rate cannot be read, the row is still stored with `fx_status = pending` and a null AUD amount.

## Where it is written

`src/lib/x402.ts`, function `writeGstLedger`, called only after settlement succeeds. The insert is `INSERT OR IGNORE` in `src/lib/gst-ledger.ts` (`recordX402Payment`), so a replay of the same transaction hash does not create a second GST event.

Configure `TURSO_LEDGER_URL` and `TURSO_LEDGER_AUTH_TOKEN`. If those are unset, the writer uses `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Apply the migration before relying on the table. Until the table exists, writes log an error and the paid response still returns.

## Monthly batch

`GET /api/ops/gst-ledger?month=YYYY-MM` with the ops token.

- JSON is one total per payer: call count, GST-inclusive AUD, GST as 1/11 of that payer's monthly AUD total, and the sum of the per-call GST components.
- `format=csv` downloads the same payer batch.
- `detail=1` adds each call.

`gstComponent` on the summary is 1/11 of the month's AUD total. `perCallGstSum` adds the stored per-call components. They can differ by a fraction of a cent because each call is rounded half-up at scale 8. Pending FX rows are counted and left out of the AUD total.

## Open items for the tax agent

1. Confirm the supplier is GST-registered, and whether GST is attributed on a cash basis at the settlement recorded here. If the supplier is not registered, this GST component must not be charged.
2. Can AUD-pegged stablecoins (AUDM, AUDD, dAUD) be valued at par, or does every digital currency, including an AUD-pegged token, need a market rate at the time of the transfer?
3. For USDC and other USD-pegged assets, is the RBA F11.1 FXRUSD rate (inverted from A$1=USD) on the rate's publication date an acceptable consistent method, or is the rate required at the UTC timestamp of the transfer?
4. For supplies under $1,000, can a monthly summary per payer wallet be the tax invoice (seller identity and ABN, date of issue, description, GST amount or a statement that the total includes GST)? A wallet address is not a legal name.
5. When a payer's month reaches $1,000 or more, the invoice also needs the buyer's identity or ABN. What has to be collected before that summary is issued?
6. Is a description of the calls in the month enough, or must each sub-cent call be listed on the invoice?
7. Which GST figure is the one to report: 1/11 of the monthly AUD total, or the sum of the per-call components?
8. Receiving digital currency for a taxable supply is still a taxable supply of the service. Disposing of USDC later for AUD may be a separate CGT or forex question. Confirm that the gap between the AUD value at receipt and the AUD value at conversion is outside this GST ledger.
9. Confirm that advertising and charging the GST-inclusive AUD amount, including on the payment challenge, is the right display for this supplier.
10. Records are generally kept for five years. Confirm that this ledger plus the on-chain transaction hash is the record to keep, and that a `pending` FX row must be backfilled before the period is lodged.
