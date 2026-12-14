// Shared response helpers for the company-data routes.

import { NextResponse } from "next/server";
import {
  StoreUnavailable,
  asAtMap,
  attributionBlock,
  attributionHeader,
  type DatasetKey,
  type Invalid,
} from "./company-data";

export function invalid(v: Invalid) {
  return NextResponse.json({ ...v.body, brand: "Milypay", charged: false }, { status: v.status, headers: { "Cache-Control": "no-store" } });
}

/** Wraps a data payload with the CC BY attribution, licence block and data date. */
export async function dataResponse(
  body: Record<string, unknown>,
  datasets: DatasetKey[],
  opts: { status?: number; maxAge?: number } = {},
) {
  let asAt: Partial<Record<DatasetKey, string | null>> = {};
  try {
    asAt = await asAtMap();
  } catch {
    asAt = {};
  }
  const status = opts.status ?? 200;
  return NextResponse.json(
    { ...body, asAt: datasets.length === 1 ? asAt[datasets[0]] ?? null : asAt, ...attributionBlock(datasets, asAt) },
    {
      status,
      headers: {
        "Cache-Control": status === 200 ? `public, max-age=${opts.maxAge ?? 3600}` : "no-store",
        "x-data-source": attributionHeader(datasets),
        "x-data-licence": "CC-BY-3.0-AU",
      },
    },
  );
}

export function storeError(e: unknown) {
  const msg = e instanceof Error ? e.message : "lookup failed";
  const unavailable = e instanceof StoreUnavailable || /D1|SQLITE|database|unavailable/i.test(msg);
  console.error("company-data error", msg);
  return NextResponse.json(
    {
      error: unavailable ? "Company data store is temporarily unavailable. You were not charged." : "Lookup failed. You were not charged.",
      code: unavailable ? "store_unavailable" : "upstream_error",
      brand: "Milypay",
    },
    { status: unavailable ? 503 : 502, headers: { "Cache-Control": "no-store", "retry-after": "60" } },
  );
}
