import { handleSearch } from "@/lib/ppsr-http";
import { validateSerialSearch } from "@/lib/ppsr";

export const dynamic = "force-dynamic";

/**
 * Serial-number / vehicle encumbrance search.
 * GET  /au-ppsr/serial?vin=6FPAAAJGSWB123456
 * GET  /au-ppsr/serial?serial=ABC12345&type=chassis|hin|aircraft
 * POST /au-ppsr/serial  { "vin": "..." } or { "serial": "...", "type": "hin" }
 */
export async function GET(req: Request) {
  return handleSearch(req, validateSerialSearch, "Security-interest serial-number search");
}

export async function POST(req: Request) {
  return handleSearch(req, validateSerialSearch, "Security-interest serial-number search");
}
