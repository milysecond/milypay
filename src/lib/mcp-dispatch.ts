/**
 * In-process dispatch for the hosted MCP endpoint (/api/mcp).
 *
 * Calls the demo API route handlers directly instead of fetching this Worker
 * over HTTP (a Worker fetching its own origin fails at runtime). Requests are
 * built with the public demo host so the payment gate treats them as free demo
 * calls, exactly like GET https://milypay.xyz/api/... . Only read-only GET
 * handlers are reachable; ops, market-data, private-payment, and MCP routes are
 * not registered.
 */
import { NextResponse } from "next/server";
import * as r0 from "@/app/api/api-catalog/route";
import * as rAgentCard from "@/app/api/agent-card/route";
import * as r1 from "@/app/api/au-abs/cpi/route";
import * as r2 from "@/app/api/au-abs/dataflows/route";
import * as r3 from "@/app/api/au-address/geocode/route";
import * as r4 from "@/app/api/au-address/search/route";
import * as r5 from "@/app/api/au-address/validate/route";
import * as r6 from "@/app/api/au-bsb/search/route";
import * as r7 from "@/app/api/au-business/business-names/route";
import * as r8 from "@/app/api/au-business/search/route";
import * as r9 from "@/app/api/au-check/route";
import * as r10 from "@/app/api/au-check/activity/route";
import * as r11 from "@/app/api/au-check/business-name/route";
import * as r12 from "@/app/api/au-check/company-name/route";
import * as r13 from "@/app/api/au-check/director-id/route";
import * as r14 from "@/app/api/au-check/email/route";
import * as r15 from "@/app/api/au-check/postcode/route";
import * as r16 from "@/app/api/au-check/reverse/route";
import * as r17 from "@/app/api/au-check/sanctions/route";
import * as r18 from "@/app/api/au-check/suburb/route";
import * as r19 from "@/app/api/au-check/tfn/route";
import * as r20 from "@/app/api/au-company/route";
import * as r21 from "@/app/api/au-company-extract/route";
import * as r22 from "@/app/api/au-company-extract/purchase/route";
import * as r23 from "@/app/api/au-company-extract/search/route";
import * as r24 from "@/app/api/au-company-report/route";
import * as r25 from "@/app/api/au-company/business-names/search/route";
import * as r26 from "@/app/api/au-company/deregistered/route";
import * as r27 from "@/app/api/au-company/sample/route";
import * as r28 from "@/app/api/au-company/search/route";
import * as r29 from "@/app/api/au-energy/route";
import * as r30 from "@/app/api/au-energy/nem/route";
import * as r31 from "@/app/api/au-energy/notices/route";
import * as r32 from "@/app/api/au-phone/route";
import * as r33 from "@/app/api/au-plates/route";
import * as r34 from "@/app/api/au-plates/check/route";
import * as r35 from "@/app/api/au-postage/route";
import * as r36 from "@/app/api/au-rides/route";
import * as r37 from "@/app/api/au-rides/eta/route";
import * as r38 from "@/app/api/au-rides/products/route";
import * as r39 from "@/app/api/au-rides/quote/route";
import * as r40 from "@/app/api/au-transit/regions/route";
import * as r41 from "@/app/api/au-weather/route";
import * as r42 from "@/app/api/domains/route";
import * as r43 from "@/app/api/domains/check/route";
import * as r44 from "@/app/api/domains/doma/route";
import * as r45 from "@/app/api/domains/doma/check/route";
import * as r46 from "@/app/api/domains/doma/order/route";
import * as r47 from "@/app/api/domains/doma/quote/route";
import * as r48 from "@/app/api/domains/quote/route";
import * as r49 from "@/app/api/mcp-server-card/route";
import * as r50 from "@/app/api/openapi/route";
import * as r51 from "@/app/api/openapi.json/route";
import * as r52 from "@/app/api/ramp/moneygram/route";
import * as r53 from "@/app/api/stats/route";
import * as r54 from "@/app/api/status/route";
import * as r55 from "@/app/api/x402-manifest/route";
import * as r56 from "@/app/api/au-abs/data/[dataflow]/route";
import * as r57 from "@/app/api/au-abs/dataflow/[id]/route";
import * as r58 from "@/app/api/au-bsb/[bsb]/route";
import * as r59 from "@/app/api/au-business-names/[abn]/route";
import * as r60 from "@/app/api/au-business/abn/[abn]/route";
import * as r61 from "@/app/api/au-business/acn/[acn]/route";
import * as r62 from "@/app/api/au-company-extract/business/[nni]/route";
import * as r63 from "@/app/api/au-company-extract/company/[nni]/route";
import * as r64 from "@/app/api/au-company-extract/extract/[id]/route";
import * as r65 from "@/app/api/au-company-extract/status/[id]/route";
import * as r66 from "@/app/api/au-company/abn/[abn]/route";
import * as r67 from "@/app/api/au-company/acn/[acn]/route";
import * as r68 from "@/app/api/au-company/acn/[acn]/history/route";
import * as r69 from "@/app/api/au-company/acn/[acn]/status/route";
import * as r70 from "@/app/api/au-energy/nem/[region]/route";
import * as r71 from "@/app/api/au-phone/[phone]/route";
import * as r72 from "@/app/api/au-super/abn/[abn]/route";
import * as r73 from "@/app/api/au-tracking/[id]/route";
import * as r74 from "@/app/api/au-transit/[region]/[feed]/route";
import * as r75 from "@/app/api/au-property/due-diligence/route";
import * as r76 from "@/app/api/au-ppsr/route";
import * as r77 from "@/app/api/au-ppsr/sample/route";
import * as r78 from "@/app/api/au-ppsr/organisation/route";
import * as r79 from "@/app/api/au-ppsr/serial/route";
import * as r80 from "@/app/api/au-ppsr/registration/route";
import * as r81 from "@/app/api/au-ppsr/searches/[id]/route";

type Handler = (req: Request, ctx?: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;
type Entry = { re: RegExp; names: string[]; catchAll: boolean; handler: Handler; takesParams: boolean };

const ROUTES: Entry[] = [
  { re: /^\/api\/api\-catalog\/?$/, names: [], catchAll: false, handler: r0.GET as unknown as Handler, takesParams: false }, // /api/api-catalog
  { re: /^\/api\/agent\-card\/?$/, names: [], catchAll: false, handler: rAgentCard.GET as unknown as Handler, takesParams: false }, // /api/agent-card
  { re: /^\/api\/au\-abs\/cpi\/?$/, names: [], catchAll: false, handler: r1.GET as unknown as Handler, takesParams: false }, // /api/au-abs/cpi
  { re: /^\/api\/au\-abs\/dataflows\/?$/, names: [], catchAll: false, handler: r2.GET as unknown as Handler, takesParams: false }, // /api/au-abs/dataflows
  { re: /^\/api\/au\-address\/geocode\/?$/, names: [], catchAll: false, handler: r3.GET as unknown as Handler, takesParams: false }, // /api/au-address/geocode
  { re: /^\/api\/au\-address\/search\/?$/, names: [], catchAll: false, handler: r4.GET as unknown as Handler, takesParams: false }, // /api/au-address/search
  { re: /^\/api\/au\-address\/validate\/?$/, names: [], catchAll: false, handler: r5.GET as unknown as Handler, takesParams: false }, // /api/au-address/validate
  { re: /^\/api\/au\-bsb\/search\/?$/, names: [], catchAll: false, handler: r6.GET as unknown as Handler, takesParams: false }, // /api/au-bsb/search
  { re: /^\/api\/au\-business\/business\-names\/?$/, names: [], catchAll: false, handler: r7.GET as unknown as Handler, takesParams: false }, // /api/au-business/business-names
  { re: /^\/api\/au\-business\/search\/?$/, names: [], catchAll: false, handler: r8.GET as unknown as Handler, takesParams: false }, // /api/au-business/search
  { re: /^\/api\/au\-check\/?$/, names: [], catchAll: false, handler: r9.GET as unknown as Handler, takesParams: false }, // /api/au-check
  { re: /^\/api\/au\-check\/activity\/?$/, names: [], catchAll: false, handler: r10.GET as unknown as Handler, takesParams: false }, // /api/au-check/activity
  { re: /^\/api\/au\-check\/business\-name\/?$/, names: [], catchAll: false, handler: r11.GET as unknown as Handler, takesParams: false }, // /api/au-check/business-name
  { re: /^\/api\/au\-check\/company\-name\/?$/, names: [], catchAll: false, handler: r12.GET as unknown as Handler, takesParams: false }, // /api/au-check/company-name
  { re: /^\/api\/au\-check\/director\-id\/?$/, names: [], catchAll: false, handler: r13.GET as unknown as Handler, takesParams: false }, // /api/au-check/director-id
  { re: /^\/api\/au\-check\/email\/?$/, names: [], catchAll: false, handler: r14.GET as unknown as Handler, takesParams: false }, // /api/au-check/email
  { re: /^\/api\/au\-check\/postcode\/?$/, names: [], catchAll: false, handler: r15.GET as unknown as Handler, takesParams: false }, // /api/au-check/postcode
  { re: /^\/api\/au\-check\/reverse\/?$/, names: [], catchAll: false, handler: r16.GET as unknown as Handler, takesParams: false }, // /api/au-check/reverse
  { re: /^\/api\/au\-check\/sanctions\/?$/, names: [], catchAll: false, handler: r17.GET as unknown as Handler, takesParams: false }, // /api/au-check/sanctions
  { re: /^\/api\/au\-check\/suburb\/?$/, names: [], catchAll: false, handler: r18.GET as unknown as Handler, takesParams: false }, // /api/au-check/suburb
  { re: /^\/api\/au\-check\/tfn\/?$/, names: [], catchAll: false, handler: r19.GET as unknown as Handler, takesParams: false }, // /api/au-check/tfn
  { re: /^\/api\/au\-company\/?$/, names: [], catchAll: false, handler: r20.GET as unknown as Handler, takesParams: false }, // /api/au-company
  { re: /^\/api\/au\-company\-extract\/?$/, names: [], catchAll: false, handler: r21.GET as unknown as Handler, takesParams: false }, // /api/au-company-extract
  { re: /^\/api\/au\-company\-extract\/purchase\/?$/, names: [], catchAll: false, handler: r22.GET as unknown as Handler, takesParams: false }, // /api/au-company-extract/purchase
  { re: /^\/api\/au\-company\-extract\/search\/?$/, names: [], catchAll: false, handler: r23.GET as unknown as Handler, takesParams: false }, // /api/au-company-extract/search
  { re: /^\/api\/au\-company\-report\/?$/, names: [], catchAll: false, handler: r24.GET as unknown as Handler, takesParams: false }, // /api/au-company-report
  { re: /^\/api\/au\-company\/business\-names\/search\/?$/, names: [], catchAll: false, handler: r25.GET as unknown as Handler, takesParams: false }, // /api/au-company/business-names/search
  { re: /^\/api\/au\-company\/deregistered\/?$/, names: [], catchAll: false, handler: r26.GET as unknown as Handler, takesParams: false }, // /api/au-company/deregistered
  { re: /^\/api\/au\-company\/sample\/?$/, names: [], catchAll: false, handler: r27.GET as unknown as Handler, takesParams: false }, // /api/au-company/sample
  { re: /^\/api\/au\-company\/search\/?$/, names: [], catchAll: false, handler: r28.GET as unknown as Handler, takesParams: false }, // /api/au-company/search
  { re: /^\/api\/au\-energy\/?$/, names: [], catchAll: false, handler: r29.GET as unknown as Handler, takesParams: false }, // /api/au-energy
  { re: /^\/api\/au\-energy\/nem\/?$/, names: [], catchAll: false, handler: r30.GET as unknown as Handler, takesParams: false }, // /api/au-energy/nem
  { re: /^\/api\/au\-energy\/notices\/?$/, names: [], catchAll: false, handler: r31.GET as unknown as Handler, takesParams: false }, // /api/au-energy/notices
  { re: /^\/api\/au\-phone\/?$/, names: [], catchAll: false, handler: r32.GET as unknown as Handler, takesParams: false }, // /api/au-phone
  { re: /^\/api\/au\-plates\/?$/, names: [], catchAll: false, handler: r33.GET as unknown as Handler, takesParams: false }, // /api/au-plates
  { re: /^\/api\/au\-plates\/check\/?$/, names: [], catchAll: false, handler: r34.GET as unknown as Handler, takesParams: false }, // /api/au-plates/check
  { re: /^\/api\/au\-postage\/?$/, names: [], catchAll: false, handler: r35.GET as unknown as Handler, takesParams: false }, // /api/au-postage
  { re: /^\/api\/au\-property\/due\-diligence\/?$/, names: [], catchAll: false, handler: r75.GET as unknown as Handler, takesParams: false }, // /api/au-property/due-diligence
  { re: /^\/api\/au\-ppsr\/?$/, names: [], catchAll: false, handler: r76.GET as unknown as Handler, takesParams: false }, // /api/au-ppsr
  { re: /^\/api\/au\-ppsr\/sample\/?$/, names: [], catchAll: false, handler: r77.GET as unknown as Handler, takesParams: false }, // /api/au-ppsr/sample
  { re: /^\/api\/au\-ppsr\/organisation\/?$/, names: [], catchAll: false, handler: r78.GET as unknown as Handler, takesParams: false }, // /api/au-ppsr/organisation
  { re: /^\/api\/au\-ppsr\/serial\/?$/, names: [], catchAll: false, handler: r79.GET as unknown as Handler, takesParams: false }, // /api/au-ppsr/serial
  { re: /^\/api\/au\-ppsr\/registration\/?$/, names: [], catchAll: false, handler: r80.GET as unknown as Handler, takesParams: false }, // /api/au-ppsr/registration
  { re: /^\/api\/au\-ppsr\/searches\/([^\/]+)\/?$/, names: ["id"], catchAll: false, handler: r81.GET as unknown as Handler, takesParams: true }, // /api/au-ppsr/searches/[id]
  { re: /^\/api\/au\-rides\/?$/, names: [], catchAll: false, handler: r36.GET as unknown as Handler, takesParams: false }, // /api/au-rides
  { re: /^\/api\/au\-rides\/eta\/?$/, names: [], catchAll: false, handler: r37.GET as unknown as Handler, takesParams: false }, // /api/au-rides/eta
  { re: /^\/api\/au\-rides\/products\/?$/, names: [], catchAll: false, handler: r38.GET as unknown as Handler, takesParams: false }, // /api/au-rides/products
  { re: /^\/api\/au\-rides\/quote\/?$/, names: [], catchAll: false, handler: r39.GET as unknown as Handler, takesParams: false }, // /api/au-rides/quote
  { re: /^\/api\/au\-transit\/regions\/?$/, names: [], catchAll: false, handler: r40.GET as unknown as Handler, takesParams: false }, // /api/au-transit/regions
  { re: /^\/api\/au\-weather\/?$/, names: [], catchAll: false, handler: r41.GET as unknown as Handler, takesParams: false }, // /api/au-weather
  { re: /^\/api\/domains\/?$/, names: [], catchAll: false, handler: r42.GET as unknown as Handler, takesParams: false }, // /api/domains
  { re: /^\/api\/domains\/check\/?$/, names: [], catchAll: false, handler: r43.GET as unknown as Handler, takesParams: false }, // /api/domains/check
  { re: /^\/api\/domains\/doma\/?$/, names: [], catchAll: false, handler: r44.GET as unknown as Handler, takesParams: false }, // /api/domains/doma
  { re: /^\/api\/domains\/doma\/check\/?$/, names: [], catchAll: false, handler: r45.GET as unknown as Handler, takesParams: false }, // /api/domains/doma/check
  { re: /^\/api\/domains\/doma\/order\/?$/, names: [], catchAll: false, handler: r46.GET as unknown as Handler, takesParams: false }, // /api/domains/doma/order
  { re: /^\/api\/domains\/doma\/quote\/?$/, names: [], catchAll: false, handler: r47.GET as unknown as Handler, takesParams: false }, // /api/domains/doma/quote
  { re: /^\/api\/domains\/quote\/?$/, names: [], catchAll: false, handler: r48.GET as unknown as Handler, takesParams: false }, // /api/domains/quote
  { re: /^\/api\/mcp\-server\-card\/?$/, names: [], catchAll: false, handler: r49.GET as unknown as Handler, takesParams: false }, // /api/mcp-server-card
  { re: /^\/api\/openapi\/?$/, names: [], catchAll: false, handler: r50.GET as unknown as Handler, takesParams: false }, // /api/openapi
  { re: /^\/api\/openapi\.json\/?$/, names: [], catchAll: false, handler: r51.GET as unknown as Handler, takesParams: false }, // /api/openapi.json
  { re: /^\/api\/ramp\/moneygram\/?$/, names: [], catchAll: false, handler: r52.GET as unknown as Handler, takesParams: false }, // /api/ramp/moneygram
  { re: /^\/api\/stats\/?$/, names: [], catchAll: false, handler: r53.GET as unknown as Handler, takesParams: false }, // /api/stats
  { re: /^\/api\/status\/?$/, names: [], catchAll: false, handler: r54.GET as unknown as Handler, takesParams: false }, // /api/status
  { re: /^\/api\/x402\-manifest\/?$/, names: [], catchAll: false, handler: r55.GET as unknown as Handler, takesParams: false }, // /api/x402-manifest
  { re: /^\/api\/au\-abs\/data\/([^\/]+)\/?$/, names: ["dataflow"], catchAll: false, handler: r56.GET as unknown as Handler, takesParams: true }, // /api/au-abs/data/[dataflow]
  { re: /^\/api\/au\-abs\/dataflow\/([^\/]+)\/?$/, names: ["id"], catchAll: false, handler: r57.GET as unknown as Handler, takesParams: true }, // /api/au-abs/dataflow/[id]
  { re: /^\/api\/au\-bsb\/([^\/]+)\/?$/, names: ["bsb"], catchAll: false, handler: r58.GET as unknown as Handler, takesParams: true }, // /api/au-bsb/[bsb]
  { re: /^\/api\/au\-business\-names\/([^\/]+)\/?$/, names: ["abn"], catchAll: false, handler: r59.GET as unknown as Handler, takesParams: true }, // /api/au-business-names/[abn]
  { re: /^\/api\/au\-business\/abn\/([^\/]+)\/?$/, names: ["abn"], catchAll: false, handler: r60.GET as unknown as Handler, takesParams: true }, // /api/au-business/abn/[abn]
  { re: /^\/api\/au\-business\/acn\/([^\/]+)\/?$/, names: ["acn"], catchAll: false, handler: r61.GET as unknown as Handler, takesParams: true }, // /api/au-business/acn/[acn]
  { re: /^\/api\/au\-company\-extract\/business\/([^\/]+)\/?$/, names: ["nni"], catchAll: false, handler: r62.GET as unknown as Handler, takesParams: true }, // /api/au-company-extract/business/[nni]
  { re: /^\/api\/au\-company\-extract\/company\/([^\/]+)\/?$/, names: ["nni"], catchAll: false, handler: r63.GET as unknown as Handler, takesParams: true }, // /api/au-company-extract/company/[nni]
  { re: /^\/api\/au\-company\-extract\/extract\/([^\/]+)\/?$/, names: ["id"], catchAll: false, handler: r64.GET as unknown as Handler, takesParams: true }, // /api/au-company-extract/extract/[id]
  { re: /^\/api\/au\-company\-extract\/status\/([^\/]+)\/?$/, names: ["id"], catchAll: false, handler: r65.GET as unknown as Handler, takesParams: true }, // /api/au-company-extract/status/[id]
  { re: /^\/api\/au\-company\/abn\/([^\/]+)\/?$/, names: ["abn"], catchAll: false, handler: r66.GET as unknown as Handler, takesParams: true }, // /api/au-company/abn/[abn]
  { re: /^\/api\/au\-company\/acn\/([^\/]+)\/?$/, names: ["acn"], catchAll: false, handler: r67.GET as unknown as Handler, takesParams: true }, // /api/au-company/acn/[acn]
  { re: /^\/api\/au\-company\/acn\/([^\/]+)\/history\/?$/, names: ["acn"], catchAll: false, handler: r68.GET as unknown as Handler, takesParams: true }, // /api/au-company/acn/[acn]/history
  { re: /^\/api\/au\-company\/acn\/([^\/]+)\/status\/?$/, names: ["acn"], catchAll: false, handler: r69.GET as unknown as Handler, takesParams: true }, // /api/au-company/acn/[acn]/status
  { re: /^\/api\/au\-energy\/nem\/([^\/]+)\/?$/, names: ["region"], catchAll: false, handler: r70.GET as unknown as Handler, takesParams: true }, // /api/au-energy/nem/[region]
  { re: /^\/api\/au\-phone\/([^\/]+)\/?$/, names: ["phone"], catchAll: false, handler: r71.GET as unknown as Handler, takesParams: true }, // /api/au-phone/[phone]
  { re: /^\/api\/au\-super\/abn\/([^\/]+)\/?$/, names: ["abn"], catchAll: false, handler: r72.GET as unknown as Handler, takesParams: true }, // /api/au-super/abn/[abn]
  { re: /^\/api\/au\-tracking\/([^\/]+)\/?$/, names: ["id"], catchAll: false, handler: r73.GET as unknown as Handler, takesParams: true }, // /api/au-tracking/[id]
  { re: /^\/api\/au\-transit\/([^\/]+)\/([^\/]+)\/?$/, names: ["region", "feed"], catchAll: false, handler: r74.GET as unknown as Handler, takesParams: true }, // /api/au-transit/[region]/[feed]
];

const DEMO_ORIGIN = "https://milypay.xyz";

function notFound(path: string): Response {
  return NextResponse.json(
    {
      error: "Not Found",
      code: "not_found",
      brand: "Milypay",
      path,
      message: "No Milypay API route matches this path.",
      resolution: "List endpoints at https://milypay.xyz/openapi.json",
    },
    { status: 404 },
  );
}

/**
 * Resolve a demo path ("/api/..." or a rewritten discovery path) by invoking the
 * matching route handler in-process. Returns the handler's Response.
 */
export async function dispatchDemoGet(target: string, incoming: Request): Promise<Response> {
  const url = new URL(target, DEMO_ORIGIN);
  let pathname = url.pathname;
  if (pathname === "/.well-known/x402") pathname = "/api/x402-manifest";
  if (pathname === "/.well-known/api-catalog") pathname = "/api/api-catalog";
  if (pathname === "/.well-known/agent-card.json" || pathname === "/.well-known/agent.json") {
    pathname = "/api/agent-card";
  }
  if (
    pathname === "/.well-known/mcp/server-card.json" ||
    pathname === "/server.json" ||
    pathname === "/mcp/server-card"
  ) {
    pathname = "/api/mcp-server-card";
  }
  if (pathname === "/openapi.json" || pathname === "/openapi") pathname = "/api/openapi";

  for (const route of ROUTES) {
    const m = route.re.exec(pathname);
    if (!m) continue;
    const params: Record<string, string> = {};
    route.names.forEach((n, idx) => {
      const raw = m[idx + 1];
      params[n] = route.catchAll ? raw : decodeURIComponent(raw);
    });
    const headers = new Headers({
      accept: "application/json",
      host: "milypay.xyz",
      "user-agent": "milypay-mcp-http",
    });
    for (const h of ["cf-connecting-ip", "x-forwarded-for"]) {
      const v = incoming.headers.get(h);
      if (v) headers.set(h, v);
    }
    const req = new Request(DEMO_ORIGIN + pathname + url.search, { method: "GET", headers });
    if (route.takesParams) {
      return route.handler(req, { params: Promise.resolve(params) });
    }
    return route.handler(req);
  }
  return notFound(pathname);
}

