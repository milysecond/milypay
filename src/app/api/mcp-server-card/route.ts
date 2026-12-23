import { NextResponse } from "next/server";
import { DISCOVERY_JSON_HEADERS, mcpServerCard } from "@/lib/discovery";

export const dynamic = "force-static";

/**
 * MCP Server Card. Rewritten from /.well-known/mcp/server-card.json,
 * /mcp/server-card, and /server.json.
 */
export function GET() {
  return NextResponse.json(mcpServerCard(), { headers: DISCOVERY_JSON_HEADERS });
}
