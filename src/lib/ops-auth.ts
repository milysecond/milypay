export function isOpsAuthorized(req: Request, expected = process.env.OPS_TOKEN?.trim()): boolean {
  if (!expected) return false;

  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ") && auth.slice(7).trim() === expected) return true;

  const url = new URL(req.url);
  const q = url.searchParams.get("token");
  if (q && q === expected) return true;

  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)milypay_ops=([^;]+)/);
  if (match && decodeURIComponent(match[1]!) === expected) return true;

  return false;
}
