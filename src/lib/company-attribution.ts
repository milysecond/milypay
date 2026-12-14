// CC BY 3.0 AU attribution for the Australian company and business-name data.
// Pure module (no runtime imports) so pages, middleware markdown and routes can share it.

export const LICENCE = {
  name: "Creative Commons Attribution 3.0 Australia (CC BY 3.0 AU)",
  url: "https://creativecommons.org/licenses/by/3.0/au/",
  terms: "https://milypay.xyz/terms#data-licences",
} as const;

export type DatasetKey = "companies" | "business_names";

export const DATASETS: Record<DatasetKey, { title: string; url: string }> = {
  companies: { title: "ASIC Company Dataset", url: "https://data.gov.au/data/dataset/asic-companies" },
  business_names: { title: "ASIC Business Names Dataset", url: "https://data.gov.au/data/dataset/asic-business-names" },
};

/**
 * Exact attribution line for one dataset. Satisfies CC BY 3.0 AU clause 4B: names the
 * licensor (attribution party), the work's title, the licensor's URI, the licence, marks
 * the changes, and disclaims endorsement.
 */
export function attributionFor(key: DatasetKey): string {
  const d = DATASETS[key];
  return (
    `Contains data from the ${d.title}, © Australian Securities and Investments Commission, ` +
    `sourced from ${d.url} and licensed under CC BY 3.0 AU (${LICENCE.url}). ` +
    `Reformatted and combined by Milypay; not endorsed by ASIC.`
  );
}

export function attributionBlock(keys: DatasetKey[], asAt: Partial<Record<DatasetKey, string | null>> = {}) {
  const uniq = [...new Set(keys)];
  return {
    attribution: uniq.map(attributionFor).join(" "),
    licence: {
      ...LICENCE,
      datasets: uniq.map((k) => ({ ...DATASETS[k], publisher: "Australian Securities and Investments Commission", asAt: asAt[k] ?? null })),
    },
  };
}

/** Short header value (ASCII) mirrored into x-data-source on every response. */
export function attributionHeader(keys: DatasetKey[]): string {
  return [...new Set(keys)]
    .map((k) => `${DATASETS[k].title} (c) ASIC, CC BY 3.0 AU, ${DATASETS[k].url}`)
    .join("; ");
}

