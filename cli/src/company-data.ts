/** Path builders for the Australian company and business-name commands. */

const digitsOnly = (s: string) => s.replace(/\D/g, "");
const looksNumeric = (s: string) => /^[\d\s-]+$/.test(s.trim());

/** `milypay company <acn|abn|name>`: 9 digits -> ACN, 11 digits -> ABN, else name search. */
export function companyPath(input: string): string {
  const d = digitsOnly(input);
  if (looksNumeric(input) && d.length === 9) return `/au-company/acn/${d}`;
  if (looksNumeric(input) && d.length === 11) return `/au-company/abn/${d}`;
  return `/au-company/search?${new URLSearchParams({ name: input.trim() })}`;
}

/** `milypay deregistered <name>` */
export function deregisteredPath(name: string): string {
  return `/au-company/deregistered?${new URLSearchParams({ q: name.trim() })}`;
}

/** `milypay business-names [registered|cancelled] <abn|name>` */
export function businessNamesPath(parts: string[]): string {
  let status: string | undefined;
  const words = [...parts];
  if (words[0] === "registered" || words[0] === "cancelled") status = words.shift();
  const input = words.join(" ").trim();
  const d = digitsOnly(input);
  if (!status && looksNumeric(input) && d.length === 11) return `/au-business-names/${d}`;
  const q = new URLSearchParams({ q: input });
  if (status) q.set("status", status);
  return `/au-company/business-names/search?${q}`;
}
