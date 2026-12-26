import express from 'express';
import { z } from 'zod';
import { Scheme } from '../models/Scheme.js';
import {
  handleVoiceAssistantQuery,
  handleVoiceAudioQuery,
} from '../services/voiceAssistant.js';

const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const schemes = await Scheme.find({}).lean();
    const result = await handleVoiceAssistantQuery(req.body || {}, schemes);
    return res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid voice request payload', details: err.errors });
    }
    console.error('Voice assistant error:', err.message);
    return res.status(502).json({
      error: 'Voice assistant could not process your request right now.',
    });
  }
});

router.post('/audio', async (req, res) => {
  try {
    const schemes = await Scheme.find({}).lean();
    const result = await handleVoiceAudioQuery(req.body || {}, schemes);
    return res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid voice audio payload', details: err.errors });
    }
    console.error('Voice audio assistant error:', err.message);
    return res.status(502).json({
      error: 'Voice audio assistant could not process your recording right now.',
    });
  }
});

export default router;
