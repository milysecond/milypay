import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as mcp from "./route.ts";
import * as apiMcp from "../api/mcp/route.ts";

const rpc = (method: string, params: Record<string, unknown> = {}) =>
  new Request("https://milypay.xyz/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });

describe("/mcp", () => {
  it("is rendered at runtime so request headers are readable", () => {
    assert.equal(mcp.dynamic, "force-dynamic");
  });

  it("delegates the Streamable HTTP transport methods to /api/mcp", () => {
    assert.equal(mcp.POST, apiMcp.POST);
    assert.equal(mcp.OPTIONS, apiMcp.OPTIONS);
    assert.equal(mcp.DELETE, apiMcp.DELETE);
  });

  it("answers POST initialize", async () => {
    const res = await mcp.POST(
      rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }),
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { result?: { serverInfo?: { name?: string } } };
    assert.equal(body.result?.serverInfo?.name, "milypay");
  });

  it("answers POST tools/list", async () => {
    const res = await mcp.POST(rpc("tools/list"));
    assert.equal(res.status, 200);
    const body = (await res.json()) as { result?: { tools?: unknown[] } };
    assert.ok(Array.isArray(body.result?.tools) && body.result!.tools!.length > 0);
  });

  it("answers OPTIONS with 204", () => {
    const res = mcp.OPTIONS();
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
  });

  it("GET with Accept: application/json returns JSON discovery", async () => {
    const res = mcp.GET(new Request("https://milypay.xyz/mcp", { headers: { accept: "application/json" } }));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /application\/json/);
    const body = (await res.json()) as { hosted?: { url?: string } };
    assert.equal(body.hosted?.url, "https://milypay.xyz/api/mcp");
  });

  it("GET with Accept: text/html returns the markdown docs", async () => {
    const res = mcp.GET(new Request("https://milypay.xyz/mcp", { headers: { accept: "text/html" } }));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /text\/markdown/);
  });
});
