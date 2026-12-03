/**
 * @requirement REQ-137 - Auth rate limit keys on the trusted proxy address (#1042)
 *
 * `x-real-ip` and the first `x-forwarded-for` entry are set by the client and
 * can be changed per request, which lets a caller dodge the rate limit. The
 * proxy in front of the app (Railway) appends the address it saw as the LAST
 * `x-forwarded-for` entry, so that is the one to trust. `TRUSTED_PROXY_HOPS`
 * (default 1) says how many proxies append to the header.
 */
export function getClientIp(
  headers: Pick<Headers, 'get'>,
  env: Record<string, string | undefined> = process.env
): string {
  const parsed = Number.parseInt(env.TRUSTED_PROXY_HOPS ?? '', 10);
  const hops = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  const entries = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  if (entries.length === 0) return '127.0.0.1';
  return entries[Math.max(0, entries.length - hops)];
}
