import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  verifyAuthToken,
  createResetToken,
  hashResetToken,
  requireAuth,
} from '../src/middleware/auth.js';

describe('Authentication crypto & bearer middleware', () => {
  it('hashes and verifies passwords with per-user salt', () => {
    const hash1 = hashPassword('StrongPass123');
    const hash2 = hashPassword('StrongPass123');
    expect(hash1).not.toBe(hash2);
    expect(verifyPassword('StrongPass123', hash1)).toBe(true);
    expect(verifyPassword('WrongPass', hash1)).toBe(false);
  });

  it('signs and verifies JWT-style session tokens and rejects tampered tokens', () => {
    const token = signAuthToken({ id: 'u1', email: 'test@example.com', name: 'Test User' });
    const decoded = verifyAuthToken(token);
    expect(decoded?.sub).toBe('u1');
    expect(decoded?.email).toBe('test@example.com');
    expect(verifyAuthToken(`${token}tampered`)).toBeNull();
  });

  it('creates SHA-256 hashed reset tokens with future expiry', () => {
    const { raw, hash, expiresAt } = createResetToken();
    expect(hashResetToken(raw)).toBe(hash);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('requireAuth blocks missing/invalid tokens with 401 and attaches req.user when valid', () => {
    const makeRes = () => ({
      statusCode: 200,
      body: null,
      status(c) {
        this.statusCode = c;
        return this;
      },
      json(p) {
        this.body = p;
        return this;
      },
    });

    const resMissing = makeRes();
    let nextCalled = false;
    requireAuth({ headers: {} }, resMissing, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(resMissing.statusCode).toBe(401);

    const token = signAuthToken({ id: 'u2', email: 'demo@example.com', name: 'Demo' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const resOk = makeRes();
    requireAuth(req, resOk, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(req.user?.email).toBe('demo@example.com');
  });
});
