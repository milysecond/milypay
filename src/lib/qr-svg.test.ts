import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { qrMatrix, qrSvg } from "./qr-svg.ts";

const SAMPLE = "https://coe.milypay.xyz/?amount=12.50&till=1&ref=abc&venue=coe";

describe("qr", () => {
  it("draws a square symbol with a quiet zone and finder squares", () => {
    const matrix = qrMatrix(SAMPLE);
    assert.equal(matrix.length, matrix[0]?.length);
    assert.ok(matrix.length >= 21 + 8);
    const q = 4;
    assert.equal(matrix[0]!.some(Boolean), false);
    assert.equal(matrix[q]![q], true);
    assert.equal(matrix[q + 6]![q + 6], true);
    assert.equal(matrix[q + 3]![q + 3], true);
    assert.equal(matrix[q + 1]![q + 1], false);
  });

  it("matches the byte-mode symbol for a till URL", () => {
    const matrix = qrMatrix(SAMPLE);
    let hash = 0;
    for (const row of matrix) {
      for (const cell of row) hash = (Math.imul(hash, 33) + (cell ? 1 : 0)) >>> 0;
    }
    assert.equal(matrix.length, 41);
    assert.equal(hash, 2938751996);
  });

  it("returns an SVG of that symbol", () => {
    const svg = qrSvg(SAMPLE);
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.match(svg, /<path fill="#070a08"/);
    assert.equal(qrSvg(SAMPLE), svg);
  });

  it("rejects an empty payload", () => {
    assert.throws(() => qrMatrix(""), /empty/);
  });
});
