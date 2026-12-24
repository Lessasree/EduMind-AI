export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  major?: string;
  dailyGoalMinutes?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MaterialFileType = 'pdf' | 'docx' | 'txt' | 'paste';

export interface StudyMaterial {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  fileName: string;
  fileType: MaterialFileType;
  fileSizeBytes: number;
  wordCount: number;
  extractedText: string;
  previewText: string;
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
  updatedAt?: { seconds: number; nanoseconds: number } | unknown;
}

export type NoteDepth = 'overview' | 'detailed' | 'cheatsheet';

export interface NoteSection {
  heading: string;
  explanation: string;
  bulletPoints: string[];
  analogy: string;
}

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface StudyNote {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  subject: string;
  depth: NoteDepth;
  summary: string;
  sections: NoteSection[];
  keyTerms: KeyTerm[];
  examTips: string[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
  updatedAt?: { seconds: number; nanoseconds: number } | unknown;
}

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  hint: string;
}

export interface Quiz {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  subject: string;
  title: string;
  difficulty: QuizDifficulty;
  focusTopic?: string;
  questions: QuizQuestion[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
  updatedAt?: { seconds: number; nanoseconds: number } | unknown;
}

export interface QuizAnswerRecord {
  questionIndex: number;
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  topic: string;
  explanation: string;
}

export interface TopicBreakdownItem {
  topic: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  quizId: string;
  materialId: string;
  quizTitle: string;
  subject: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  answers: QuizAnswerRecord[];
  topicBreakdown: TopicBreakdownItem[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
}

export type CardMastery = 'new' | 'review' | 'familiar' | 'mastered';

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  tip: string;
  topic: string;
  mastery: CardMastery;
}

export interface FlashcardDeck {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  subject: string;
  title: string;
  cards: Flashcard[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
  updatedAt?: { seconds: number; nanoseconds: number } | unknown;
}

export type StudyTaskType = 'notes' | 'flashcards' | 'quiz' | 'review' | 'recall';

export interface StudyPlanTask {
  id: string;
  title: string;
  type: StudyTaskType;
  durationMinutes: number;
  detail: string;
  completed: boolean;
}

export interface StudyPlanDay {
  dayNumber: number;
  label: string;
  theme: string;
  totalMinutes: number;
  tasks: StudyPlanTask[];
}

export interface StudyPlan {
  id: string;
  ownerId: string;
  title: string;
  goal: string;
  targetDate: string;
  dailyHours: number;
  focusTopics: string[];
  materialTitles: string[];
  overview: string;
  days: StudyPlanDay[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
  updatedAt?: { seconds: number; nanoseconds: number } | unknown;
}

export interface TutorMessage {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  question: string;
  directAnswer: string;
  explanation: string;
  analogy: string;
  keyTakeaway: string;
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
}

export interface CoachRecommendation {
  topic: string;
  issue: string;
  actionStep: string;
  quickExplanation: string;
}

export interface CoachAdvice {
  id: string;
  ownerId: string;
  summary: string;
  recommendations: CoachRecommendation[];
  studyTips: string[];
  createdAt?: { seconds: number; nanoseconds: number } | unknown;
}

export interface AggregatedTopicStat {
  topic: string;
  correct: number;
  total: number;
  missed: number;
  accuracy: number;
  status: 'Needs Focus' | 'Developing' | 'Strong';
}

export type NavSection =
  | 'dashboard'
  | 'materials'
  | 'notes'
  | 'quizzes'
  | 'flashcards'
  | 'tutor'
  | 'progress'
  | 'study-plan';

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = (value as { seconds: number }).seconds;
    return new Date(secs * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (value instanceof Date) {
    return value.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Recently';
}

export function getTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return (value as { seconds: number }).seconds * 1000;
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

export function generateDocId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${safePrefix}_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}
