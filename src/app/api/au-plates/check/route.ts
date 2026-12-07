import { NextResponse } from "next/server";
import {
  checkAllStates,
  checkPlate,
  httpStatusFor,
  httpStatusForAll,
  validatePlateRequest,
} from "@/lib/plates";
import { PRICE } from "@/lib/prices";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

const ATTRIBUTION =
  "Availability from each state's official plate checker (VPlates VIC, Department of Transport WA). Indicative only; not affiliated; subject to final approval.";

/**
 * GET /au-plates/check?combination=ONESOL&state=VIC[&vehicleType=car|motorcycle|trailer]
 * state=ALL fans out across every state (priced higher).
 *
 * Input is validated BEFORE the x402 gate: bad combinations get 400 and states
 * without an automatable checker get 501, never a payment challenge. Upstream
 * failures return 502/503, so withX402 does not settle the payment.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const check = validatePlateRequest(url.searchParams);
  if (!check.ok) {
    return NextResponse.json(check.body, { status: check.status });
  }
  const { combination, states, multi, vehicleType } = check;

  return withX402(
    req,
    {
      price: multi ? PRICE.platesCheckAll : PRICE.platesCheck,
      description: multi ? `AU plate availability (all states)` : `AU plate availability ${states[0]}`,
    },
    async () => {
      if (multi) {
        const all = await checkAllStates(combination, vehicleType);
        const status = httpStatusForAll(all);
        return NextResponse.json(
          status === 200
            ? { ...all, attribution: ATTRIBUTION }
            : { error: "No state checker answered; you were not charged.", code: "upstream_error", ...all },
          { status, headers: { "Cache-Control": "no-store", "x-data-source": ATTRIBUTION } },
        );
      }
      const r = await checkPlate(states[0]!, combination, vehicleType);
      const status = httpStatusFor(r);
      const headers: Record<string, string> = { "Cache-Control": "no-store", "x-data-source": ATTRIBUTION };
      if (status !== 200) {
        const retry = r.error?.retryAfterSeconds;
        if (retry) headers["retry-after"] = String(retry);
        return NextResponse.json(
          {
            ...r,
            error: `${r.error?.message || "Upstream check failed"} You were not charged.`,
            code: r.error?.code || "upstream_error",
            upstream: r.error,
            brand: "Milypay",
          },
          { status, headers },
        );
      }
      return NextResponse.json({ ...r, attribution: ATTRIBUTION }, { headers });
    },
  );
}
