<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Verify

`pnpm verify` is the check for this repo. It typechecks the site, the CLI, the SDK, and the ring package, then lints, runs the unit tests, and builds the site.

Fixed human prices are fields on `PRICE` in `src/lib/prices.ts`. Pass that field to `withX402`. Do not write a bare price string, and do not call `audPrice()` outside `src/lib/prices.ts` except when `src/lib/domains.ts` or `src/lib/doma.ts` parses a registrar quote. Atomic conversion lives only in `ring/src/amount.ts`.

A quoted charge uses `VARIABLE_PRICE` in the catalogues and an `AudPrice` from `audPrice()` at the quote boundary. Facilitator verify and settle results are `readVerifyVerdict` / `readSettleVerdict`: `success: false` is rejected even when a transaction id is present, and the string `"true"` is not a success.
