import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/middleware/rateLimiter.js';

function createMockRes() {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    setHeader(name, value) {
      headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('createRateLimiter middleware', () => {
  it('allows requests under limit and sets rate-limit headers', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, now: () => 1000 });
    const req = { ip: '1.2.3.4' };

    const res1 = createMockRes();
    let next1 = false;
    limiter(req, res1, () => {
      next1 = true;
    });
    expect(next1).toBe(true);
    expect(res1.headers['X-RateLimit-Limit']).toBe('2');
    expect(res1.headers['X-RateLimit-Remaining']).toBe('1');

    const res2 = createMockRes();
    let next2 = false;
    limiter(req, res2, () => {
      next2 = true;
    });
    expect(next2).toBe(true);
    expect(res2.headers['X-RateLimit-Remaining']).toBe('0');
  });

  it('blocks requests above limit with HTTP 429 and Retry-After', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      message: 'Slow down',
      now: () => 10_000,
    });
    const req = { ip: '5.6.7.8' };

    limiter(req, createMockRes(), () => {});
    const blockedRes = createMockRes();
    let nextCalled = false;
    limiter(req, blockedRes, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.headers['Retry-After']).toBe('60');
    expect(blockedRes.body?.error).toBe('Slow down');
  });

  it('isolates limits per IP and resets after the window expires', () => {
    let clock = 0;
    const limiter = createRateLimiter({ windowMs: 10_000, max: 1, now: () => clock });

    limiter({ ip: '10.0.0.1' }, createMockRes(), () => {});
    const otherIpRes = createMockRes();
    let otherNext = false;
    limiter({ ip: '10.0.0.2' }, otherIpRes, () => {
      otherNext = true;
    });
    expect(otherNext).toBe(true);

    // Advance past window
    clock = 10_001;
    const resetRes = createMockRes();
    let resetNext = false;
    limiter({ ip: '10.0.0.1' }, resetRes, () => {
      resetNext = true;
    });
    expect(resetNext).toBe(true);
  });
});
