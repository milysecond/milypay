import { NextResponse } from "next/server";
import { GET as addressValidateGet } from "@/app/api/au-address/validate/route";
import { GET as abnLookupGet } from "@/app/api/au-business/abn/[abn]/route";
import { GET as companyByAcnGet } from "@/app/api/au-company/acn/[acn]/route";
import { GET as companyByAbnGet } from "@/app/api/au-company/abn/[abn]/route";
import { GET as companySearchGet } from "@/app/api/au-company/search/route";
import { GET as bsbLookupGet } from "@/app/api/au-bsb/[bsb]/route";
import { GET as sanctionsGet } from "@/app/api/au-check/sanctions/route";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

const DEMO_ORIGIN = "https://milypay.xyz";
const PRICE = "0.04";

type CheckSection =
  | { status: "ok"; http_status: number; data: unknown }
  | { status: "not_found"; http_status: number; error: string; data?: unknown }
  | { status: "error"; http_status: number; error: string; code?: string }
  | { status: "skipped"; reason: string };

function internalRequest(pathWithQuery: string): Request {
  return new Request(`${DEMO_ORIGIN}${pathWithQuery}`, {
    method: "GET",
    headers: {
      accept: "application/json",
      host: "milypay.xyz",
      "user-agent": "milypay-due-diligence-internal",
    },
  });
}

async function runSubCheck(invoke: () => Promise<Response>): Promise<CheckSection> {
  try {
    const res = await invoke();
    let parsed: unknown = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }

    if (res.ok) {
      return { status: "ok", http_status: res.status, data: parsed };
    }

    const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    const errMsg =
      (typeof obj?.error === "string" && obj.error) ||
      (typeof obj?.message === "string" && obj.message) ||
      `Sub-check failed with HTTP ${res.status}`;
    const errCode = typeof obj?.code === "string" ? obj.code : undefined;

    if (res.status === 404) {
      return {
        status: "not_found",
        http_status: 404,
        error: errMsg,
        ...(parsed !== null ? { data: parsed } : {}),
      };
    }

    return {
      status: "error",
      http_status: res.status,
      error: errMsg,
      ...(errCode ? { code: errCode } : {}),
    };
  } catch (e) {
    return {
      status: "error",
      http_status: 500,
      error: e instanceof Error ? e.message : "Sub-check threw an unexpected error",
    };
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const address = (searchParams.get("address") || "").trim();
  const abnRaw = (searchParams.get("abn") || "").trim();
  const acnRaw = (searchParams.get("acn") || "").trim();
  const company = (searchParams.get("company") || "").trim();
  const bsbRaw = (searchParams.get("bsb") || "").trim();
  const entityRaw = (searchParams.get("entity") || "").trim();

  if (!address && !abnRaw && !acnRaw && !company && !bsbRaw && !entityRaw) {
    return NextResponse.json(
      {
        error: "Supply at least one query parameter: address, abn, acn, company, bsb, or entity.",
        code: "missing_parameters",
        brand: "Milypay",
        params: {
          address: "Australian street address to validate",
          abn: "11-digit Australian Business Number",
          acn: "9-digit Australian Company Number",
          company: "Australian company name to search",
          bsb: "6-digit Australian BSB (with or without hyphen)",
          entity: "Person or entity name for sanctions screening (defaults to company if provided)",
        },
        examples: [
          "/au-property/due-diligence?address=1+Bligh+St+Sydney+NSW+2000&abn=49004028077&bsb=012002&entity=BHP+Group+Limited",
          "/au-property/due-diligence?address=101+Collins+St+Melbourne+VIC+3000&acn=004028077",
        ],
      },
      { status: 400 },
    );
  }

  const abnDigits = abnRaw.replace(/\D/g, "");
  const acnDigits = acnRaw.replace(/\D/g, "");
  const bsbDigits = bsbRaw.replace(/\D/g, "");
  const sanctionsName = entityRaw || company;

  return withX402(
    req,
    {
      price: PRICE,
      description: "Australian property due-diligence report",
    },
    async () => {
      const addressPromise: Promise<CheckSection> = address
        ? runSubCheck(() =>
            addressValidateGet(
              internalRequest(`/api/au-address/validate?q=${encodeURIComponent(address)}`),
            ),
          )
        : Promise.resolve({ status: "skipped", reason: "No address parameter supplied" });

      const abnPromise: Promise<CheckSection> = abnRaw
        ? runSubCheck(() =>
            abnLookupGet(
              internalRequest(`/api/au-business/abn/${encodeURIComponent(abnDigits || abnRaw)}`),
              { params: Promise.resolve({ abn: abnDigits || abnRaw }) },
            ),
          )
        : Promise.resolve({ status: "skipped", reason: "No abn parameter supplied" });

      const companyPromise: Promise<CheckSection> = acnRaw
        ? runSubCheck(() =>
            companyByAcnGet(
              internalRequest(`/api/au-company/acn/${encodeURIComponent(acnDigits || acnRaw)}`),
              { params: Promise.resolve({ acn: acnDigits || acnRaw }) },
            ),
          )
        : abnRaw
          ? runSubCheck(() =>
              companyByAbnGet(
                internalRequest(`/api/au-company/abn/${encodeURIComponent(abnDigits || abnRaw)}`),
                { params: Promise.resolve({ abn: abnDigits || abnRaw }) },
              ),
            )
          : company
            ? runSubCheck(() =>
                companySearchGet(
                  internalRequest(`/api/au-company/search?name=${encodeURIComponent(company)}`),
                ),
              )
            : Promise.resolve({
                status: "skipped",
                reason: "No acn, abn, or company parameter supplied",
              });

      const bsbPromise: Promise<CheckSection> = bsbRaw
        ? runSubCheck(() =>
            bsbLookupGet(
              internalRequest(`/api/au-bsb/${encodeURIComponent(bsbDigits || bsbRaw)}`),
              { params: Promise.resolve({ bsb: bsbDigits || bsbRaw }) },
            ),
          )
        : Promise.resolve({ status: "skipped", reason: "No bsb parameter supplied" });

      const sanctionsPromise: Promise<CheckSection> = sanctionsName
        ? runSubCheck(() =>
            sanctionsGet(
              internalRequest(`/api/au-check/sanctions?name=${encodeURIComponent(sanctionsName)}`),
            ),
          )
        : Promise.resolve({
            status: "skipped",
            reason: "No entity or company parameter supplied",
          });

      const [addressRes, abnRes, companyRes, bsbRes, sanctionsRes] = await Promise.all([
        addressPromise,
        abnPromise,
        companyPromise,
        bsbPromise,
        sanctionsPromise,
      ]);

      const sections = {
        address: addressRes,
        abn: abnRes,
        company: companyRes,
        bsb: bsbRes,
        sanctions: sanctionsRes,
      };

      const checksRun = (Object.keys(sections) as Array<keyof typeof sections>).filter(
        (k) => sections[k].status !== "skipped",
      );

      let ok = 0;
      let notFound = 0;
      let errors = 0;
      let skipped = 0;
      for (const sec of Object.values(sections)) {
        if (sec.status === "ok") ok += 1;
        else if (sec.status === "not_found") notFound += 1;
        else if (sec.status === "error") errors += 1;
        else skipped += 1;
      }

      return NextResponse.json(
        {
          brand: "Milypay",
          service: "au-property-due-diligence",
          timestamp: new Date().toISOString(),
          query: {
            address: address || null,
            abn: abnRaw || null,
            acn: acnRaw || null,
            company: company || null,
            bsb: bsbRaw || null,
            entity: sanctionsName || null,
          },
          checks_run: checksRun,
          summary: {
            requested: checksRun.length,
            ok,
            not_found: notFound,
            errors,
            skipped,
            all_ok: checksRun.length > 0 && ok === checksRun.length,
          },
          ...sections,
          coming_soon: ["title_searches"],
        },
        {
          headers: {
            "Cache-Control": "private, no-store",
          },
        },
      );
    },
  );
}
