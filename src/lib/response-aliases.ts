/**
 * Copy current public response fields onto older key names.
 * The alias is the key only. The value is the same object as the current field.
 */
export function withDeprecatedKeys<T extends Record<string, unknown>>(
  body: T,
  aliases: Record<string, keyof T & string>,
): T & Record<string, unknown> {
  const out: Record<string, unknown> = { ...body };
  for (const [alias, key] of Object.entries(aliases)) {
    out[alias] = body[key];
  }
  return out as T & Record<string, unknown>;
}

/** Status JSON fields that older clients still read by the previous key names. */
export function statusPaymentFields(input: {
  configured: boolean;
  extracts: boolean;
  environment: string;
  demoSandbox: boolean;
}) {
  const walletFunding = { funding: true, session: "/ramp/moneygram/session", demo: "/fund" };
  const extracts = {
    configured: input.configured,
    extracts: input.extracts,
    environment: input.environment,
    demoSandbox: input.demoSandbox,
  };
  return withDeprecatedKeys(
    { walletFunding, extracts },
    { moneygram: "walletFunding", businessapi: "extracts" },
  );
}

/** OpenAPI fragments for the deprecated key aliases. Descriptions name keys, not suppliers. */
export function deprecatedKeySchemas() {
  return {
    FundingHint: {
      type: "object",
      description: "Wallet funding hint on a 402 body. topUp is the current key.",
      properties: {
        topUp: { type: "object" },
        moneygram: {
          type: "object",
          deprecated: true,
          description: "Deprecated alias of topUp. The value is identical. Key name only.",
        },
      },
    },
    Status: {
      type: "object",
      properties: {
        walletFunding: { type: "object" },
        moneygram: {
          type: "object",
          deprecated: true,
          description: "Deprecated alias of walletFunding. The value is identical. Key name only.",
        },
        extracts: { type: "object" },
        businessapi: {
          type: "object",
          deprecated: true,
          description: "Deprecated alias of extracts. The value is identical. Key name only.",
        },
      },
    },
  };
}
