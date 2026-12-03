/**
 * @requirement REQ-137 - Auth rate limit keys on the trusted proxy address (#1042)
 */
import { describe, it, expect } from 'vitest';
import { getClientIp } from '@/lib/client-ip';
import { checkRateLimit } from '@/lib/rate-limiter';

const h = (map: Record<string, string>) => ({
  get: (k: string) => map[k.toLowerCase()] ?? null,
});

describe('[REQ-137][AC1] getClientIp', () => {
  it('uses the last x-forwarded-for entry, the one the proxy appended', () => {
    expect(
      getClientIp(h({ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }), {})
    ).toBe('203.0.113.9');
  });

  it('ignores a client-set x-real-ip and a spoofed first entry', () => {
    const ip = getClientIp(
      h({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '8.8.8.8, 203.0.113.9' }),
      {}
    );
    expect(ip).toBe('203.0.113.9');
  });

  it('honours TRUSTED_PROXY_HOPS for two proxies', () => {
    expect(
      getClientIp(h({ 'x-forwarded-for': '203.0.113.9, 10.0.0.2' }), {
        TRUSTED_PROXY_HOPS: '2',
      })
    ).toBe('203.0.113.9');
  });

  it('falls back to loopback with no header', () => {
    expect(getClientIp(h({}), {})).toBe('127.0.0.1');
  });
});

describe('[REQ-137][AC2] /api/auth limit is 30 a minute', () => {
  it('allows 30 calls from one address and refuses the 31st', () => {
    const key = `test-${Math.random()}:strict`;
    for (let i = 0; i < 30; i++) {
      expect(checkRateLimit(key, 'strict').allowed).toBe(true);
    }
    expect(checkRateLimit(key, 'strict').allowed).toBe(false);
  });
});
