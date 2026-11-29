import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeBase64GtfsBody, validateTransitRequest } from "./transit-utils.ts";

describe("validateTransitRequest", () => {
  it("404s an unknown region before any payment challenge", () => {
    const r = validateTransitRequest("zzz", "vehicles");
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, { error: "Unknown region 'zzz'. Use seq, sa, vic, or nsw." });
  });

  it("accepts every live region, case-insensitively", () => {
    for (const region of ["seq", "sa", "vic", "nsw", "SEQ", " Nsw "]) {
      const r = validateTransitRequest(region, "summary");
      assert.equal(r.ok, true, region);
    }
  });

  it("normalises feed aliases", () => {
    const cases: Record<string, string> = {
      vehicle: "vehicles",
      "vehicle-positions": "vehicles",
      trips: "trip-updates",
      trip_updates: "trip-updates",
      "service-alerts": "alerts",
      SUMMARY: "summary",
    };
    for (const [input, feed] of Object.entries(cases)) {
      const r = validateTransitRequest("seq", input);
      assert.ok(r.ok && r.feed === feed, input);
    }
  });

  it("400s an unknown feed", () => {
    const r = validateTransitRequest("seq", "nope");
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.status, 400);
    assert.equal(r.body.code, "bad_request");
  });
});

describe("decodeBase64GtfsBody", () => {
  // Header of a real FeedMessage: field 1 { gtfs_realtime_version: "1.0", incrementality: 0, timestamp }
  const raw = new Uint8Array([
    0x0a, 0x0d, 0x0a, 0x03, 0x31, 0x2e, 0x30, 0x10, 0x00, 0x18, 0xac, 0x87, 0x87, 0xd8, 0x06,
  ]);

  it("leaves raw protobuf alone", () => {
    assert.equal(decodeBase64GtfsBody(raw), null);
  });

  it("decodes a base64 text body (Adelaide Metro service_alerts)", () => {
    const b64 = new TextEncoder().encode(btoa(String.fromCharCode(...raw)) + "\n");
    assert.equal(b64[0], 0x43); // "C" — the byte protobufjs rejected with "invalid wire type 7"
    assert.deepEqual(decodeBase64GtfsBody(b64), raw);
  });

  it("returns null for non-base64 binary", () => {
    assert.equal(decodeBase64GtfsBody(new Uint8Array([0x12, 0x00, 0xff, 0x01, 0x02, 0x03, 0x04, 0x05])), null);
  });
});
