import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolvePpsrCommand } from "../src/ppsr.ts";

describe("milypay ppsr CLI", () => {
  it("resolves catalogue and sample", () => {
    assert.deepEqual(resolvePpsrCommand([]), { kind: "json", path: "/au-ppsr" });
    assert.deepEqual(resolvePpsrCommand(["catalogue"]), { kind: "json", path: "/au-ppsr" });
    assert.deepEqual(resolvePpsrCommand(["sample"]), { kind: "json", path: "/au-ppsr/sample" });
  });

  it("resolves organisation searches by positional ACN/ABN or explicit flags", () => {
    assert.deepEqual(resolvePpsrCommand(["organisation", "004 028 077"]), {
      kind: "json",
      path: "/au-ppsr/organisation?acn=004028077",
    });
    assert.deepEqual(resolvePpsrCommand(["org", "49 004 028 077"]), {
      kind: "json",
      path: "/au-ppsr/organisation?abn=49004028077",
    });
    assert.deepEqual(resolvePpsrCommand(["organisation", "--arbn", "123456789"]), {
      kind: "json",
      path: "/au-ppsr/organisation?arbn=123456789",
    });
    assert.throws(() => resolvePpsrCommand(["organisation", "12345"]), /9-digit ACN/);
  });

  it("resolves serial searches for VIN and typed serials", () => {
    assert.deepEqual(resolvePpsrCommand(["serial", "6FPAAAJG307K12345"]), {
      kind: "json",
      path: "/au-ppsr/serial?vin=6FPAAAJG307K12345",
    });
    assert.deepEqual(resolvePpsrCommand(["vin", "6FPAAAJG307K12345"]), {
      kind: "json",
      path: "/au-ppsr/serial?vin=6FPAAAJG307K12345",
    });
    assert.deepEqual(resolvePpsrCommand(["serial", "AU-ABC12345D607", "--type", "hin"]), {
      kind: "json",
      path: "/au-ppsr/serial?serial=AU-ABC12345D607&type=hin",
    });
    assert.throws(() => resolvePpsrCommand(["serial", "--serial", "ABC123"]), /--type/);
  });

  it("resolves 15-digit registration lookups", () => {
    assert.deepEqual(resolvePpsrCommand(["registration", "202401010001234"]), {
      kind: "json",
      path: "/au-ppsr/registration?number=202401010001234",
    });
    assert.throws(() => resolvePpsrCommand(["reg", "12345"]), /15-digit/);
  });

  it("resolves search status and certificate downloads", () => {
    assert.deepEqual(resolvePpsrCommand(["status", "srch_123", "--token", "tok_abc"]), {
      kind: "json",
      path: "/au-ppsr/searches/srch_123?token=tok_abc",
    });
    assert.deepEqual(
      resolvePpsrCommand(["certificate", "srch_123", "cert_456", "--out", "cert.pdf"], "tok_env"),
      {
        kind: "certificate",
        path: "/au-ppsr/searches/srch_123/certificates/cert_456?token=tok_env",
        out: "cert.pdf",
      },
    );
  });
});
