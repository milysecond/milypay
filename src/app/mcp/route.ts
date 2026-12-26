import { NextResponse } from "next/server";

// Runtime route: request headers (Accept) must be read per request, and the
// hosted MCP transport methods below are delegated to /api/mcp.
export const dynamic = "force-dynamic";

/**
 * Some MCP clients are configured with https://milypay.xyz/mcp (the docs page)
 * instead of the hosted endpoint https://milypay.xyz/api/mcp. Serve the same
 * stateless Streamable HTTP transport here so those clients work unchanged.
 */
export { POST, DELETE, OPTIONS } from "../api/mcp/route";

const BODY = `# Milypay MCP

Milypay exposes a **hosted Streamable HTTP MCP endpoint** at \`https://milypay.xyz/api/mcp\` (read-only tools on the free demo host) and a **stdio MCP server** for local clients, including paid calls.

## Hosted

\`\`\`json
{
  "mcpServers": {
    "milypay": { "url": "https://milypay.xyz/api/mcp" }
  }
}
\`\`\`

## Run locally (stdio)

\`\`\`bash
npx -y milypay mcp
\`\`\`

## Claude / Cursor

\`\`\`json
{
  "mcpServers": {
    "milypay": {
      "command": "npx",
      "args": ["-y", "milypay", "mcp"],
      "env": { "MILYPAY_HOST": "demo" }
    }
  }
}
\`\`\`

Paid tools: set \`MILYPAY_PRIVATE_KEY\` and \`MILYPAY_HOST=api\`.

## Related discovery

- Agents: https://milypay.xyz/agents.md
- OpenAPI: https://milypay.xyz/openapi.json
- x402: https://milypay.xyz/.well-known/x402
- API catalog: https://milypay.xyz/.well-known/api-catalog
- npm: https://www.npmjs.com/package/milypay

A Milysec company.
`;

export function GET(req: Request) {
  const accept = req.headers.get("accept") || "";
  if (accept.includes("application/json")) {
    return NextResponse.json(
      {
        brand: "Milypay",
        transport: "stdio",
        hosted: { transport: "streamable-http", url: "https://milypay.xyz/api/mcp", mode: "read-only, demo host" },
        command: "npx",
        args: ["-y", "milypay", "mcp"],
        package: "milypay",
        env: {
          demo: { MILYPAY_HOST: "demo" },
          paid: {
            MILYPAY_HOST: "api",
            MILYPAY_PRIVATE_KEY: "<base58 solana secret>",
          },
        },
        docs: "https://milypay.xyz/agents.md",
        openapi: "https://milypay.xyz/openapi.json",
        x402: "https://milypay.xyz/.well-known/x402",
        note: "Hosted MCP: POST JSON-RPC to https://milypay.xyz/api/mcp. Stdio: npx milypay mcp",
      },
      {
        headers: {
          "Cache-Control": "public, max-age=3600",
          "Access-Control-Allow-Origin": "*",
        },
      },
    );
  }

  return new NextResponse(BODY, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
