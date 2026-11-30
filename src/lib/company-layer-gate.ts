import { NextResponse } from "next/server";
import { companyDataLayerPaidEnabled, companyLayerAccess } from "./company-layer.ts";
import { apiError } from "./errors.ts";
import { isThrottled } from "./throttle.ts";
import { withX402 } from "./x402.ts";

export async function withCompanyDataLayer(
  req: Request,
  opts: { price: string; description: string; attribution: string },
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const host = req.headers.get("host") || "";
  const access = companyLayerAccess(host, companyDataLayerPaidEnabled());
  if (access === "withheld") {
    return NextResponse.json(
      {
        error: "coming soon",
        code: "coming_soon",
        message:
          "Paid access to this company-data endpoint is not available yet. A free sample is on the demo host.",
        attribution: opts.attribution,
      },
      {
        status: 404,
        headers: { "Cache-Control": "no-store", "x-data-source": opts.attribution },
      },
    );
  }
  if (access === "paid") {
    return withX402(req, { price: opts.price, description: opts.description }, handler);
  }
  if (await isThrottled(req)) {
    return apiError(
      429,
      "rate_limited",
      "Rate limit exceeded. Slow down and retry.",
      { retryAfterSeconds: 60, attribution: opts.attribution },
      { "retry-after": "60" },
    );
  }
  return handler();
}
