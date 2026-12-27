import express from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  createResetToken,
  hashResetToken,
  requireAuth,
} from '../middleware/auth.js';
import { sendPasswordResetEmail, isEmailConfigured } from '../services/mailer.js';

const router = express.Router();

const SignupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const SigninSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
});

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Reset token is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

// POST /api/auth/signup
router.post('/signup', async (req, res, next) => {
  try {
    const body = SignupSchema.parse(req.body || {});
    const existing = await User.findOne({ email: body.email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const user = await User.create({
      name: body.name,
      email: body.email,
      passwordHash: hashPassword(body.password),
    });
    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid signup input.' });
    }
    return next(err);
  }
});

// POST /api/auth/signin
router.post('/signin', async (req, res, next) => {
  try {
    const body = SigninSchema.parse(req.body || {});
    const user = await User.findOne({ email: body.email });
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signAuthToken(user);
    return res.json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid sign-in input.' });
    }
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: req.user,
    emailConfigured: isEmailConfigured(),
  });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res, next) => {
  try {
    const body = ForgotPasswordSchema.parse(req.body || {});
    if (!isEmailConfigured()) {
      return res.status(503).json({
        error:
          'Password reset email is not configured yet. Add RESEND_API_KEY, EMAIL_FROM, and AUTH_JWT_SECRET to backend/.env.',
        emailConfigured: false,
      });
    }

    const user = await User.findOne({ email: body.email });
    if (user) {
      const { raw, hash, expiresAt } = createResetToken();
      user.resetTokenHash = hash;
      user.resetTokenExpiresAt = expiresAt;
      await user.save();

      const emailResult = await sendPasswordResetEmail({
        to: user.email,
        resetToken: raw,
      });
      if (!emailResult.sent) {
        return res.status(502).json({
          error: emailResult.reason || 'Could not send reset email right now.',
          emailConfigured: emailResult.emailConfigured,
        });
      }
    }

    // Generic response prevents leaking which emails are registered
    return res.json({
      ok: true,
      emailConfigured: true,
      message: 'If an account matches that email, a password reset link and token have been sent.',
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid email address.' });
    }
    return next(err);
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res, next) => {
  try {
    const body = ResetPasswordSchema.parse(req.body || {});
    const tokenHash = hashResetToken(body.token);
    const user = await User.findOne({
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset token.' });
    }
    user.passwordHash = hashPassword(body.newPassword);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    await user.save();

    return res.json({ ok: true, message: 'Password updated successfully. You can sign in now.' });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid reset input.' });
    }
    return next(err);
  }
});

export default router;
