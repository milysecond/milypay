# Changelog

## 0.3.0 — 2026-11-30

This release publishes `milypay@0.3.0` (CLI + MCP) and `milypay-sdk@0.3.0` to npm. They include Base settlement, number plates, and Helius Rings, which were on `main` but not in `milypay@0.2.6` or `milypay-sdk@0.2.0`.

### CLI / MCP (`milypay`)
- Pay on Base mainnet (`eip155:8453`) with `MILYPAY_EVM_PRIVATE_KEY` (`--network base`, `--asset USDC|AUDM`, or `MILYPAY_NETWORK` / `MILYPAY_ASSET`) via `@x402/evm`. Solana stays the default when both keys are set.
- `milypay plates` and MCP `plates_check` for personalised/custom plate availability.
- `milypay ring` and MCP `ring_*` tools for the Helius Rings private rail (beta; USDC/AUDD on Solana).

### SDK (`milypay-sdk`)
- Base payments (`evmPrivateKey`, `network: "base"`, `asset: "USDC"|"AUDM"`), Basescan receipts, plus `plates` and `check` helpers.

### Site / API (already on main)
- Payment `$receipt.explorerUrl` → https://sol.new/receipt/<sig> (Basescan for Base payments).
- x402 on Base mainnet via PayAI, gated on `BASE_PAY_TO`: USDC (EIP-3009) and AUDM (18 decimals, Permit2 + `eip2612GasSponsoring`).

## Unreleased

### CLI / MCP (`milypay`) — 0.3.1 ready to publish
- Examples section on `milypay --help`, plus per-command help (`milypay help company-extract`, `milypay company-extract --help`). The previous `asic` / `asic-extract` command names remain as hidden aliases.
- Print `error.cause` (and undici syscall/hostname) instead of a bare `Error: fetch failed`.
- After a paid 402, surface the API `paymentError` (facilitator verify/settle reason), not only "Payment Required".
- Refuse a Base payment when the signer is the 402 `payTo` (the Milypay fee wallet).

### API / site
- Public pages renamed to `/company-data-api` and `/au-company-extract` (API and docs). Old `/asic-company-api` and `/au-asic-extract` paths 301 to the new slugs. MCP tools are `company_extract_*` (`asic_extract_*` remains a hidden alias).
- Advertise `extensions.milypayFunding` with the required x402 v2 `info` object so PayAI `/verify` no longer rejects Base (and other) payments with "missing required 'info' property".
- User-facing copy no longer names the company extract supplier. Product wording is "Australian company extract" (test-mode catalogue remains clearly marked).


## 0.2.0 — 2026-08-02

### CLI / MCP (`milypay`)
- First-party MCP stdio server: `npx milypay mcp` (17 tools)
- Claude/Cursor config documented
- Free demo host + paid API host modes

### Site
- `/status` public health page + deep probes (`/api/status?deep=1`)
- `/quickstart` paste-ready MCP setup
- Stable API error shape (`code`, `brand`, `docs`)
- Paid responses attach `$receipt` + `X-Milypay-Tx` / explorer URL when settlement returns a signature
- pay.sh provider YAML scaffold in `pay.sh/milypay.yaml`

### SDK
- `milypay-sdk` (unscoped; `@milypay` org TBD) TypeScript client (`packages/sdk`)

## 0.1.0 — 2026-08-01

- Initial `milypay` CLI on npm
- Demo + paid x402 call paths

