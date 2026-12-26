import { handleSearch } from "@/lib/ppsr-http";
import { validateRegistrationLookup } from "@/lib/ppsr";

export const dynamic = "force-dynamic";

/**
 * Security-interest registration-number lookup (15-digit registration number).
 * GET  /au-ppsr/registration?number=201905030000278
 * POST /au-ppsr/registration  { "registrationNumber": "201905030000278" }
 */
export async function GET(req: Request) {
  return handleSearch(req, validateRegistrationLookup, "Security-interest registration lookup");
}

export async function POST(req: Request) {
  return handleSearch(req, validateRegistrationLookup, "Security-interest registration lookup");
}
