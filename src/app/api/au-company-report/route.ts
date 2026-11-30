import { NextResponse } from "next/server";
import {
  BusinessApiError,
  bapiEnvFromRequest,
  orderAndFetchExtract,
} from "@/lib/businessapi";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

const ATTRIBUTION =
  "Source: ASIC company extract (official product, not the free ASIC Company Dataset)";

function clientExtractError(message: string, fallback: string): string {
  if (/business\s*api|businessapi|bapi_|acceleon/i.test(message)) return fallback;
  return message;
}

// Live retail price on api.milypay.xyz. Website demos use sandbox (free, throttled).
const PRICE = "12.00";

/**
 * Official ASIC company extract.
 *
 * Host routing:
 *   milypay.xyz / www / demo  -> Business API test keys (sandbox), free + throttled
 *   api.milypay.xyz           -> live keys, always paid via x402
 *
 * Prefer free gov sources for basic company identity (/au-company, /au-business).
 * Query: ?acn=695484756&type=current|historical
 */
async function handle(req: Request, acn: string, extractType?: string) {
  const environment = bapiEnvFromRequest(req);
  const isDemo = environment === "test";

  return withX402(
    req,
    {
      price: PRICE,
      description: `ASIC company extract for ACN ${acn}${isDemo ? " (sandbox demo)" : ""}`,
      // Only charge on the API host / live path. Website demos use free sandbox.
      alwaysPaid: !isDemo,
    },
    async () => {
      try {
        const digits = acn.replace(/\D/g, "");
        if (digits.length === 0 || digits.length > 9) {
          return NextResponse.json({ error: "ACN must be up to 9 digits" }, { status: 400 });
        }

        const extract = await orderAndFetchExtract(digits, extractType || "current", {
          environment,
        });

        return NextResponse.json(
          {
            ...extract,
            attribution: isDemo
              ? `${ATTRIBUTION} [sandbox demo - not a live ASIC extract]`
              : ATTRIBUTION,
          },
          {
            headers: {
              "Cache-Control": "private, no-store",
              "x-data-source": isDemo ? `${ATTRIBUTION} (sandbox)` : ATTRIBUTION,
              "x-extract-environment": environment,
            },
          },
        );
      } catch (e) {
        if (e instanceof BusinessApiError) {
          if (e.needsPaymentMethod) {
            return NextResponse.json(
              {
                error: "Live extracts are temporarily unavailable",
                code: "upstream_payment_method_required",
                hint: "Website demos use the sandbox automatically.",
              },
              { status: 503 },
            );
          }
          if (e.status === 400 || e.status === 422) {
            return NextResponse.json(
              { error: clientExtractError(e.message, "The extract request was rejected"), code: e.code },
              { status: 400 },
            );
          }
          if (e.status === 404) {
            return NextResponse.json(
              { error: clientExtractError(e.message, "Company extract not found"), code: e.code },
              { status: 404 },
            );
          }
          return NextResponse.json(
            { error: clientExtractError(e.message, "Company extract is temporarily unavailable"), code: e.code },
            { status: 502 },
          );
        }
        const msg = e instanceof Error ? e.message : "company extract failed";
        const missing = msg.includes("BAPI_SECRET_KEY") || msg.includes("BAPI_TEST_SECRET_KEY");
        return NextResponse.json(
          { error: missing ? "Company extract is not configured" : "Company extract failed" },
          { status: missing ? 503 : 502 },
        );
      }
    },
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const acn = searchParams.get("acn") || "";
  const extractType = searchParams.get("type") || undefined;
  if (!acn.trim()) {
    return NextResponse.json({ error: "acn query param is required" }, { status: 400 });
  }
  return handle(req, acn, extractType);
}

export async function POST(req: Request) {
  let body: { acn?: string; extractType?: string; type?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "JSON body required" }, { status: 400 });
  }
  const acn = body.acn || "";
  if (!acn.trim()) {
    return NextResponse.json({ error: "acn is required" }, { status: 400 });
  }
  return handle(req, acn, body.extractType || body.type);
}
