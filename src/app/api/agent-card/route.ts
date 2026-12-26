import { NextResponse } from "next/server";
import { DISCOVERY_JSON_HEADERS, agentCard } from "@/lib/discovery";

export const dynamic = "force-static";

/** A2A Agent Card. Rewritten from /.well-known/agent-card.json and /.well-known/agent.json. */
export function GET() {
  return NextResponse.json(agentCard(), { headers: DISCOVERY_JSON_HEADERS });
}
