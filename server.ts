import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { issueDemoToken, requireFirebaseAuth } from './server/auth.ts';
import { parseStudyFile } from './server/parsers.ts';
import {
  answerTutorQuestion,
  formatGeminiError,
  generateCoachAdvice,
  generateFlashcards,
  generateQuiz,
  generateStudyNotes,
  generateStudyPlan,
} from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);

// Basic security headers (no X-Frame-Options so AI Studio preview iframe works)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.json({ limit: '2mb' }));

// Lightweight in-memory rate limiter for AI/upload routes
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = req.user?.uid || req.ip || 'anon';
    const now = Date.now();
    const current = rateBucket.get(key);
    if (!current || now > current.resetAt) {
      rateBucket.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
    current.count += 1;
    next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // 12 MB
    files: 1,
  },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const demoAuthSchema = z.object({
  name: z.string().max(120).optional().default(''),
  email: z.string().max(200).optional().default(''),
});

// Clearly identified Demo Login session issuer (never receives or stores passwords)
app.post('/api/auth/demo', rateLimit(30, 60_000), (req, res) => {
  const parsed = demoAuthSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid demo login details.' });
    return;
  }
  const session = issueDemoToken({
    name: parsed.data.name,
    email: parsed.data.email,
  });
  res.json(session);
});

// Upload & Parse PDF / DOCX / TXT
app.post(
  '/api/materials/parse',
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  upload.single('file'),
  async (req, res) => {
    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ error: 'Please select a PDF or DOCX file to upload.' });
        return;
      }

      const parsed = await parseStudyFile(file.buffer, file.originalname);
      res.json({
        fileName: path.basename(file.originalname).slice(0, 200),
        fileSizeBytes: file.size,
        ...parsed,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status >= 400 && status < 600 ? status : 400).json({ error: message });
    }
  },
);

const notesSchema = z.object({
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(80),
  content: z.string().min(20).max(80000),
  depth: z.enum(['overview', 'detailed', 'cheatsheet']).default('detailed'),
});

app.post('/api/ai/notes', requireFirebaseAuth, rateLimit(20, 60_000), async (req, res) => {
  const parsed = notesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notes request payload.' });
    return;
  }
  try {
    const notes = await generateStudyNotes(parsed.data);
    res.json(notes);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const quizSchema = z.object({
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(80),
  content: z.string().min(20).max(80000),
  questionCount: z.number().int().min(1).max(50).default(10),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  focusTopic: z.string().max(120).optional(),
});

app.post('/api/ai/quiz', requireFirebaseAuth, rateLimit(20, 60_000), async (req, res) => {
  const parsed = quizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz request payload.' });
    return;
  }
  try {
    const quiz = await generateQuiz(parsed.data);
    res.json(quiz);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const flashcardsSchema = z.object({
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(80),
  content: z.string().min(20).max(80000),
  cardCount: z.number().int().min(1).max(50).default(10),
});

app.post('/api/ai/flashcards', requireFirebaseAuth, rateLimit(20, 60_000), async (req, res) => {
  const parsed = flashcardsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid flashcards request payload.' });
    return;
  }
  try {
    const deck = await generateFlashcards(parsed.data);
    res.json(deck);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const tutorSchema = z.object({
  question: z.string().min(2).max(2000),
  materialTitle: z.string().max(200).optional(),
  content: z.string().max(80000).optional(),
  history: z
    .array(
      z.object({
        question: z.string().max(2000),
        directAnswer: z.string().max(3000),
      }),
    )
    .max(6)
    .default([]),
});

app.post('/api/ai/tutor', requireFirebaseAuth, rateLimit(30, 60_000), async (req, res) => {
  const parsed = tutorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question.' });
    return;
  }
  try {
    const answer = await answerTutorQuestion(parsed.data);
    res.json(answer);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const coachSchema = z.object({
  weakTopics: z
    .array(
      z.object({
        topic: z.string().max(120),
        accuracy: z.number().min(0).max(100),
        missed: z.number().int().min(0),
        attempts: z.number().int().min(1),
      }),
    )
    .max(20),
  recentMisses: z
    .array(
      z.object({
        question: z.string().max(800),
        topic: z.string().max(120),
        correctAnswer: z.string().max(400),
      }),
    )
    .max(20),
  overallAccuracy: z.number().min(0).max(100),
  totalQuizzes: z.number().int().min(0),
});

app.post('/api/ai/coach', requireFirebaseAuth, rateLimit(15, 60_000), async (req, res) => {
  const parsed = coachSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid progress analytics payload.' });
    return;
  }
  try {
    const advice = await generateCoachAdvice(parsed.data);
    res.json(advice);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const planSchema = z.object({
  goal: z.string().min(3).max(400),
  targetDate: z.string().min(4).max(30),
  dailyHours: z.number().min(0.5).max(12),
  numDays: z.number().int().min(2).max(14),
  focusTopics: z.array(z.string().max(120)).max(20).default([]),
  materialTitles: z.array(z.string().max(200)).max(20).default([]),
});

app.post('/api/ai/study-plan', requireFirebaseAuth, rateLimit(15, 60_000), async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid study plan request.' });
    return;
  }
  try {
    const plan = await generateStudyPlan(parsed.data);
    res.json(plan);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Handle multer errors cleanly
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File is too large. Please upload a file under 12 MB.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  },
);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Study AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Study AI server:', err);
  process.exit(1);
});
