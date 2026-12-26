import { handleSearch } from "@/lib/ppsr-http";
import { validateOrganisationSearch } from "@/lib/ppsr";

export const dynamic = "force-dynamic";

/**
 * Organisation grantor search on the Australian personal property securities register.
 * GET  /au-ppsr/organisation?acn=004028077   (or abn, arbn, arsn; or ?type=acn&number=...)
 * POST /au-ppsr/organisation  { "acn": "004028077" }
 * Individual grantor searches are not offered. Invalid input 400s and an
 * unconfigured upstream 503s, both before any payment challenge.
 */
export async function GET(req: Request) {
  return handleSearch(req, validateOrganisationSearch, "Security-interest organisation grantor search");
}

export async function POST(req: Request) {
  return handleSearch(req, validateOrganisationSearch, "Security-interest organisation grantor search");
}
