import { GoogleGenAI } from '@google/genai';

const MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function parseJsonSafe<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(fallbackMsg);
  }
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error(fallbackMsg);
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('DEADLINE_EXCEEDED');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'Gemini request failed.';
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI quota limit reached briefly. Please wait a moment and try again.',
    };
  }
  return { status: 500, message: raw };
}

export async function extractTextFromPdf(buffer: Buffer, fileName: string): Promise<string> {
  const ai = getAiClient();
  const base64 = buffer.toString('base64');

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You are an accurate document text extractor for student study materials. Extract all readable educational content, headings, definitions, bullet points, formulas, and table values cleanly in plain readable text with line breaks. Do not add commentary, introductions, or markdown fences.',
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64,
        },
        {
          type: 'text',
          text: `Extract the full study content from "${fileName}" cleanly so a student can generate notes, quizzes, and flashcards from it. Preserve headings and key details.`,
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
    }),
  );

  return interaction.output_text ?? '';
}

export interface GeneratedNotesPayload {
  summary: string;
  sections: Array<{
    heading: string;
    explanation: string;
    bulletPoints: string[];
    analogy: string;
  }>;
  keyTerms: Array<{
    term: string;
    definition: string;
  }>;
  examTips: string[];
}

export async function generateStudyNotes(params: {
  title: string;
  subject: string;
  content: string;
  depth: 'overview' | 'detailed' | 'cheatsheet';
}): Promise<GeneratedNotesPayload> {
  const ai = getAiClient();
  const depthGuidance =
    params.depth === 'overview'
      ? 'Keep it crisp and beginner-friendly with 3–4 focused sections, 5–7 key terms, and 3 exam tips.'
      : params.depth === 'cheatsheet'
        ? 'Format as a high-yield exam cheat sheet with 4–6 punchy sections, crisp formulas/rules/contrasts, 8–12 key terms, and 5 high-value exam pitfalls/tips.'
        : 'Produce thorough, easy-to-understand study notes with 5–8 structured sections, clear analogies, 8–14 key terms, and 4–6 exam tips.';

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL,
      system_instruction: `You are an expert tutor creating clear, student-friendly study notes grounded strictly in the provided study material. Use plain, direct language that makes complex concepts click quickly. Do not use raw markdown symbols like ** or ## inside JSON strings. ${depthGuidance}`,
      input: `Material Title: ${params.title}\nSubject: ${params.subject}\n\nStudy Material Content:\n${params.content.slice(0, 60000)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: 'A clear, engaging executive summary of the material.',
            },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  heading: { type: 'string' },
                  explanation: { type: 'string' },
                  bulletPoints: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  analogy: {
                    type: 'string',
                    description: 'A relatable real-world analogy or memory anchor.',
                  },
                },
                required: ['heading', 'explanation', 'bulletPoints', 'analogy'],
              },
            },
            keyTerms: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  term: { type: 'string' },
                  definition: { type: 'string' },
                },
                required: ['term', 'definition'],
              },
            },
            examTips: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['summary', 'sections', 'keyTerms', 'examTips'],
        },
      },
      store: false,
    }),
  );

  return parseJsonSafe<GeneratedNotesPayload>(
    interaction.output_text,
    'Could not parse generated study notes.',
  );
}

export interface GeneratedQuizPayload {
  title: string;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    topic: string;
    hint: string;
  }>;
}

export async function generateQuiz(params: {
  title: string;
  subject: string;
  content: string;
  questionCount: number;
  difficulty: 'easy' | 'medium' | 'hard';
  focusTopic?: string;
}): Promise<GeneratedQuizPayload> {
  const ai = getAiClient();
  const focusClause = params.focusTopic?.trim()
    ? `Focus heavily on the topic: "${params.focusTopic.trim()}".`
    : 'Cover a balanced mix of core concepts across the material.';

  let quizTitle = `${params.title} Quiz`;
  const collected: GeneratedQuizPayload['questions'] = [];
  const seenQuestions = new Set<string>();

  for (let pass = 0; pass < 3 && collected.length < params.questionCount; pass++) {
    const remaining = params.questionCount - collected.length;
    const avoidBlock =
      collected.length > 0
        ? `\n\nDo NOT repeat or paraphrase any of these already-created questions:\n${collected
            .map((q, i) => `${i + 1}. ${q.question}`)
            .join('\n')}`
        : '';

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL,
        system_instruction: `You are a university instructor designing fair, rigorous multiple-choice quizzes strictly grounded in the provided study material. Generate EXACTLY ${remaining} unique questions (no more, no fewer) at ${params.difficulty} difficulty. Each question MUST have exactly 4 distinct options, a valid correctIndex (0, 1, 2, or 3), a concise helpful hint (without giving away the letter), a short specific topic label (2–4 words, consistent across related questions so weak topics can be tracked), and a clear explanation of why the correct answer is right and why common distractors fall short. No markdown symbols inside strings.`,
        input: `Material Title: ${params.title}\nSubject: ${params.subject}\n${focusClause}${avoidBlock}\n\nStudy Material Content:\n${params.content.slice(0, 60000)}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    topic: { type: 'string' },
                    hint: { type: 'string' },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation', 'topic', 'hint'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
        store: false,
      }),
    );

    const parsed = parseJsonSafe<GeneratedQuizPayload>(
      interaction.output_text,
      'Could not parse generated quiz.',
    );
    if (pass === 0 && parsed.title) {
      quizTitle = String(parsed.title).slice(0, 180);
    }

    for (const q of parsed.questions ?? []) {
      if (collected.length >= params.questionCount) break;
      if (!Array.isArray(q.options) || q.options.length !== 4) continue;
      const text = String(q.question).trim().slice(0, 800);
      const norm = text.toLowerCase();
      if (!text || seenQuestions.has(norm)) continue;
      seenQuestions.add(norm);
      collected.push({
        question: text,
        options: q.options.map((opt) => String(opt).slice(0, 300)),
        correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
        explanation: String(q.explanation).slice(0, 1200),
        topic: String(q.topic || params.subject).slice(0, 80),
        hint: String(q.hint || 'Think about the core definition in your notes.').slice(0, 400),
      });
    }
  }

  if (collected.length === 0) {
    throw new Error('Quiz generation did not return valid questions. Please try again.');
  }

  if (collected.length < params.questionCount) {
    throw new Error(
      `Gemini returned ${collected.length} unique questions instead of ${params.questionCount}. Please try a smaller number or try again.`,
    );
  }

  return {
    title: quizTitle,
    questions: collected,
  };
}

export interface GeneratedFlashcardsPayload {
  title: string;
  cards: Array<{
    front: string;
    back: string;
    tip: string;
    topic: string;
  }>;
}

export async function generateFlashcards(params: {
  title: string;
  subject: string;
  content: string;
  cardCount: number;
}): Promise<GeneratedFlashcardsPayload> {
  const ai = getAiClient();
  let deckTitle = `${params.title} Flashcards`;
  const collected: GeneratedFlashcardsPayload['cards'] = [];
  const seenFronts = new Set<string>();

  for (let pass = 0; pass < 3 && collected.length < params.cardCount; pass++) {
    const remaining = params.cardCount - collected.length;
    const avoidBlock =
      collected.length > 0
        ? `\n\nDo NOT repeat or duplicate any of these existing card prompts:\n${collected
            .map((c, i) => `${i + 1}. ${c.front}`)
            .join('\n')}`
        : '';

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL,
        system_instruction: `You are a learning scientist designing effective active-recall flashcards strictly grounded in the provided study material. Generate EXACTLY ${remaining} unique, crisp flashcards (no more, no fewer). Front should be a clear question or concept prompt. Back should be a concise, memorable answer. Tip should be a quick example or mnemonic. Topic should be 2–4 words. No markdown syntax inside strings.`,
        input: `Material Title: ${params.title}\nSubject: ${params.subject}${avoidBlock}\n\nStudy Material Content:\n${params.content.slice(0, 60000)}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              cards: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    front: { type: 'string' },
                    back: { type: 'string' },
                    tip: { type: 'string' },
                    topic: { type: 'string' },
                  },
                  required: ['front', 'back', 'tip', 'topic'],
                },
              },
            },
            required: ['title', 'cards'],
          },
        },
        store: false,
      }),
    );

    const parsed = parseJsonSafe<GeneratedFlashcardsPayload>(
      interaction.output_text,
      'Could not parse generated flashcards.',
    );
    if (pass === 0 && parsed.title) {
      deckTitle = String(parsed.title).slice(0, 180);
    }

    for (const c of parsed.cards ?? []) {
      if (collected.length >= params.cardCount) break;
      const front = String(c.front).trim().slice(0, 400);
      const back = String(c.back).trim().slice(0, 800);
      const norm = front.toLowerCase();
      if (!front || !back || seenFronts.has(norm)) continue;
      seenFronts.add(norm);
      collected.push({
        front,
        back,
        tip: String(c.tip || '').slice(0, 400),
        topic: String(c.topic || params.subject).slice(0, 80),
      });
    }
  }

  if (collected.length === 0) {
    throw new Error('Flashcard generation did not return valid cards. Please try again.');
  }

  if (collected.length < params.cardCount) {
    throw new Error(
      `Gemini returned ${collected.length} unique flashcards instead of ${params.cardCount}. Please try a smaller number or try again.`,
    );
  }

  return {
    title: deckTitle,
    cards: collected,
  };
}

export interface TutorAnswerPayload {
  directAnswer: string;
  explanation: string;
  analogy: string;
  keyTakeaway: string;
}

export async function answerTutorQuestion(params: {
  question: string;
  materialTitle?: string;
  content?: string;
  history: Array<{ question: string; directAnswer: string }>;
}): Promise<TutorAnswerPayload> {
  const ai = getAiClient();

  const historyBlock = params.history
    .slice(-4)
    .map((h) => `Previous Q: ${h.question}\nPrevious A: ${h.directAnswer}`)
    .join('\n\n');

  const contextBlock = params.content
    ? `Reference Material ("${params.materialTitle || 'Student Material'}"):\n${params.content.slice(0, 50000)}\n\n`
    : '';

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You are Study AI, a clear, patient academic tutor. When reference study material is provided, anchor your explanation directly to it and point out if a detail goes beyond the uploaded document. Structure every answer cleanly into directAnswer, step-by-step explanation, a relatable analogy, and a single crisp keyTakeaway. Avoid raw markdown formatting inside JSON strings.',
      input: `${contextBlock}${historyBlock ? `Recent Conversation:\n${historyBlock}\n\n` : ''}Student Question: ${params.question}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            directAnswer: { type: 'string' },
            explanation: { type: 'string' },
            analogy: { type: 'string' },
            keyTakeaway: { type: 'string' },
          },
          required: ['directAnswer', 'explanation', 'analogy', 'keyTakeaway'],
        },
      },
      store: false,
    }),
  );

  return parseJsonSafe<TutorAnswerPayload>(
    interaction.output_text,
    'Could not parse tutor explanation.',
  );
}

export interface CoachAdvicePayload {
  summary: string;
  recommendations: Array<{
    topic: string;
    issue: string;
    actionStep: string;
    quickExplanation: string;
  }>;
  studyTips: string[];
}

export async function generateCoachAdvice(params: {
  weakTopics: Array<{ topic: string; accuracy: number; missed: number; attempts: number }>;
  recentMisses: Array<{ question: string; topic: string; correctAnswer: string }>;
  overallAccuracy: number;
  totalQuizzes: number;
}): Promise<CoachAdvicePayload> {
  const ai = getAiClient();

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You are a supportive academic learning coach. Analyze the student’s actual quiz accuracy, weak topics, and missed questions. Give specific, concrete, encouraging improvement advice and mini-explanations that directly address their gaps. Avoid markdown symbols inside JSON strings.',
      input: JSON.stringify(params, null, 2),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  topic: { type: 'string' },
                  issue: { type: 'string' },
                  actionStep: { type: 'string' },
                  quickExplanation: { type: 'string' },
                },
                required: ['topic', 'issue', 'actionStep', 'quickExplanation'],
              },
            },
            studyTips: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['summary', 'recommendations', 'studyTips'],
        },
      },
      store: false,
    }),
  );

  return parseJsonSafe<CoachAdvicePayload>(
    interaction.output_text,
    'Could not parse AI improvement plan.',
  );
}

export interface GeneratedStudyPlanPayload {
  title: string;
  overview: string;
  days: Array<{
    dayNumber: number;
    label: string;
    theme: string;
    totalMinutes: number;
    tasks: Array<{
      id: string;
      title: string;
      type: 'notes' | 'flashcards' | 'quiz' | 'review' | 'recall';
      durationMinutes: number;
      detail: string;
    }>;
  }>;
}

export async function generateStudyPlan(params: {
  goal: string;
  targetDate: string;
  dailyHours: number;
  numDays: number;
  focusTopics: string[];
  materialTitles: string[];
}): Promise<GeneratedStudyPlanPayload> {
  const ai = getAiClient();
  const cappedDays = Math.min(14, Math.max(2, params.numDays));
  const dailyMinutes = Math.round(params.dailyHours * 60);

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL,
      system_instruction: `You are an expert study strategist creating a realistic, personalized ${cappedDays}-day study plan. Each day should fit within roughly ${dailyMinutes} minutes and include 2–4 actionable study tasks mixing notes review, flashcards, practice quizzes, weak-topic review, and active recall. Prioritize the student's weak/focus topics early and build spaced repetition into later days. Output valid JSON with no markdown symbols inside strings.`,
      input: JSON.stringify(
        {
          goal: params.goal,
          targetDate: params.targetDate,
          dailyMinutes,
          numDays: cappedDays,
          focusTopics: params.focusTopics,
          materials: params.materialTitles,
        },
        null,
        2,
      ),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            overview: { type: 'string' },
            days: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  dayNumber: { type: 'integer' },
                  label: { type: 'string' },
                  theme: { type: 'string' },
                  totalMinutes: { type: 'integer' },
                  tasks: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['notes', 'flashcards', 'quiz', 'review', 'recall'],
                        },
                        durationMinutes: { type: 'integer' },
                        detail: { type: 'string' },
                      },
                      required: ['title', 'type', 'durationMinutes', 'detail'],
                    },
                  },
                },
                required: ['dayNumber', 'label', 'theme', 'totalMinutes', 'tasks'],
              },
            },
          },
          required: ['title', 'overview', 'days'],
        },
      },
      store: false,
    }),
  );

  const parsed = parseJsonSafe<GeneratedStudyPlanPayload>(
    interaction.output_text,
    'Could not parse generated study plan.',
  );

  return {
    title: String(parsed.title || params.goal).slice(0, 180),
    overview: String(parsed.overview || '').slice(0, 1900),
    days: (parsed.days ?? []).slice(0, cappedDays).map((day, dIdx) => ({
      dayNumber: Number(day.dayNumber) || dIdx + 1,
      label: String(day.label || `Day ${dIdx + 1}`).slice(0, 60),
      theme: String(day.theme || 'Focused Review').slice(0, 120),
      totalMinutes: Math.max(15, Number(day.totalMinutes) || dailyMinutes),
      tasks: (day.tasks ?? []).slice(0, 6).map((task, tIdx) => ({
        id: `d${dIdx + 1}_t${tIdx + 1}`,
        title: String(task.title).slice(0, 140),
        type: ['notes', 'flashcards', 'quiz', 'review', 'recall'].includes(task.type)
          ? task.type
          : 'review',
        durationMinutes: Math.max(5, Math.min(240, Number(task.durationMinutes) || 25)),
        detail: String(task.detail || '').slice(0, 400),
      })),
    })),
  };
}
