# Changelog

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

## Unreleased
- Payment `$receipt.explorerUrl` → https://sol.new/receipt/<sig>
- x402 on Base mainnet (`eip155:8453`) via PayAI, gated on `BASE_PAY_TO`: USDC (EIP-3009) and AUDM (18 decimals, Permit2 + `eip2612GasSponsoring`). v1 `base` alias, case-insensitive EVM asset matching, Basescan receipts (Tempo receipts unchanged).
- CLI / MCP / SDK: pay on Base with `MILYPAY_EVM_PRIVATE_KEY` (`--network base`, `--asset USDC|AUDM`, or `MILYPAY_NETWORK` / `MILYPAY_ASSET`) via `@x402/evm`. Not yet published to npm.
