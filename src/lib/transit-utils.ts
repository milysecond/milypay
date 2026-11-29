/**
 * Dependency-free transit helpers (safe to import from routes and node:test).
 *
 * - validateTransitRequest: reject unknown regions/feeds BEFORE the x402 gate,
 *   so api.milypay.xyz returns 404/400 instead of a 402 challenge for a call
 *   that can never succeed.
 * - decodeBase64GtfsBody: some upstreams (Adelaide Metro service_alerts) send
 *   the protobuf base64-encoded with Content-Type: application/json.
 */

export const TRANSIT_REGION_IDS = ["seq", "sa", "vic", "nsw"] as const;

export type TransitFeed = "vehicles" | "trip-updates" | "alerts" | "summary";

const FEED_ALIASES: Record<string, TransitFeed> = {
  vehicles: "vehicles",
  vehicle: "vehicles",
  "vehicle-positions": "vehicles",
  "trip-updates": "trip-updates",
  trips: "trip-updates",
  trip_updates: "trip-updates",
  alerts: "alerts",
  "service-alerts": "alerts",
  summary: "summary",
};

export type TransitRequestCheck =
  | { ok: true; region: string; feed: TransitFeed }
  | { ok: false; status: 400 | 404; body: Record<string, unknown> };

export function validateTransitRequest(region: string, feed: string): TransitRequestCheck {
  const regionKey = region.trim().toLowerCase();
  if (!(TRANSIT_REGION_IDS as readonly string[]).includes(regionKey)) {
    // Same body the handler already returns on the demo host.
    return {
      ok: false,
      status: 404,
      body: { error: `Unknown region '${region}'. Use seq, sa, vic, or nsw.` },
    };
  }
  const feedKey = FEED_ALIASES[feed.toLowerCase()];
  if (!feedKey) {
    return {
      ok: false,
      status: 400,
      body: {
        error: `Unknown feed '${feed}'. Use vehicles | trip-updates | alerts | summary`,
        code: "bad_request",
        brand: "Milypay",
      },
    };
  }
  return { ok: true, region: regionKey, feed: feedKey };
}

function isBase64Byte(b: number): boolean {
  return (
    (b >= 0x41 && b <= 0x5a) || // A-Z
    (b >= 0x61 && b <= 0x7a) || // a-z
    (b >= 0x30 && b <= 0x39) || // 0-9
    b === 0x2b || // +
    b === 0x2f || // /
    b === 0x3d || // =
    b === 0x0a || // \n
    b === 0x0d // \r
  );
}

/**
 * If `buf` is a base64 text body (not raw protobuf), return the decoded bytes.
 * Raw GTFS-RT FeedMessages start with 0x0a (field 1 header), which is never
 * treated as base64 here. Returns null when the body is not base64.
 */
export function decodeBase64GtfsBody(buf: Uint8Array): Uint8Array | null {
  if (buf.length < 8 || buf[0] === 0x0a) return null;
  for (let i = 0; i < buf.length; i++) {
    if (!isBase64Byte(buf[i]!)) return null;
  }
  let bin: string;
  try {
    bin = atob(new TextDecoder().decode(buf).replace(/\s+/g, ""));
  } catch {
    return null;
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
