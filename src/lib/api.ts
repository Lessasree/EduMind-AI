import { auth } from './firebase.ts';
import { getDemoSession, type DemoSession } from './demoSession.ts';
import type {
  CoachRecommendation,
  NoteDepth,
  NoteSection,
  KeyTerm,
  QuizDifficulty,
  QuizQuestion,
  StudyPlanDay,
} from '../types/index.ts';

export async function apiStartDemoSession(params: {
  name: string;
  email: string;
}): Promise<DemoSession> {
  const response = await fetch('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.name.slice(0, 120),
      email: params.email.slice(0, 200),
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    token?: string;
    user?: {
      uid?: string;
      email?: string;
      name?: string;
      displayName?: string;
      isDemo?: boolean;
    };
  };
  if (!response.ok || !data.token || !data.user?.uid) {
    throw new Error(data.error || 'Could not start demo session.');
  }
  const email = (data.user.email || params.email || 'demo-student').trim();
  const displayName = (
    data.user.displayName ||
    data.user.name ||
    params.name ||
    email.split('@')[0] ||
    'Demo Student'
  ).trim();
  return {
    token: data.token,
    user: {
      uid: data.user.uid,
      displayName,
      email,
      isDemo: true,
    },
  };
}

async function getAuthToken(): Promise<string> {
  const demo = getDemoSession();
  if (demo?.token) {
    return demo.token;
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  return user.getIdToken();
}

async function apiJson<T>(url: string, body: unknown): Promise<T> {
  const token = await getAuthToken();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export async function apiParseFile(file: File): Promise<{
  fileName: string;
  fileSizeBytes: number;
  fileType: 'pdf' | 'docx' | 'txt';
  extractedText: string;
  previewText: string;
  wordCount: number;
  truncated: boolean;
}> {
  const token = await getAuthToken();
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/materials/parse', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Upload failed (${response.status}).`);
  }
  return data;
}

export async function apiGenerateNotes(params: {
  title: string;
  subject: string;
  content: string;
  depth: NoteDepth;
}): Promise<{
  summary: string;
  sections: NoteSection[];
  keyTerms: KeyTerm[];
  examTips: string[];
}> {
  return apiJson('/api/ai/notes', params);
}

export async function apiGenerateQuiz(params: {
  title: string;
  subject: string;
  content: string;
  questionCount: number;
  difficulty: QuizDifficulty;
  focusTopic?: string;
}): Promise<{
  title: string;
  questions: QuizQuestion[];
}> {
  return apiJson('/api/ai/quiz', params);
}

export async function apiGenerateFlashcards(params: {
  title: string;
  subject: string;
  content: string;
  cardCount: number;
}): Promise<{
  title: string;
  cards: Array<{ front: string; back: string; tip: string; topic: string }>;
}> {
  return apiJson('/api/ai/flashcards', params);
}

export async function apiAskTutor(params: {
  question: string;
  materialTitle?: string;
  content?: string;
  history: Array<{ question: string; directAnswer: string }>;
}): Promise<{
  directAnswer: string;
  explanation: string;
  analogy: string;
  keyTakeaway: string;
}> {
  return apiJson('/api/ai/tutor', params);
}

export async function apiGenerateCoachAdvice(params: {
  weakTopics: Array<{ topic: string; accuracy: number; missed: number; attempts: number }>;
  recentMisses: Array<{ question: string; topic: string; correctAnswer: string }>;
  overallAccuracy: number;
  totalQuizzes: number;
}): Promise<{
  summary: string;
  recommendations: CoachRecommendation[];
  studyTips: string[];
}> {
  return apiJson('/api/ai/coach', params);
}

export async function apiGenerateStudyPlan(params: {
  goal: string;
  targetDate: string;
  dailyHours: number;
  numDays: number;
  focusTopics: string[];
  materialTitles: string[];
}): Promise<{
  title: string;
  overview: string;
  days: Array<Omit<StudyPlanDay, 'tasks'> & { tasks: Array<Omit<StudyPlanDay['tasks'][number], 'completed'>> }>;
}> {
  return apiJson('/api/ai/study-plan', params);
}
