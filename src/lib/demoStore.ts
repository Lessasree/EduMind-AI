import type {
  CoachAdvice,
  FlashcardDeck,
  Quiz,
  QuizAttempt,
  StudyMaterial,
  StudyNote,
  StudyPlan,
  TutorMessage,
  UserProfile,
} from '../types/index.ts';
import type { WorkspaceData } from './firestore.ts';

interface DemoWorkspaceState extends WorkspaceData {
  profile: UserProfile | null;
}

const createEmpty = (): DemoWorkspaceState => ({
  profile: null,
  materials: [],
  notes: [],
  quizzes: [],
  attempts: [],
  decks: [],
  studyPlans: [],
  tutorMessages: [],
  coachAdvice: [],
});

let state: DemoWorkspaceState = createEmpty();

function nowTimestamp() {
  return { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
}

export function resetDemoStore(): void {
  state = createEmpty();
}

export function demoEnsureProfile(uid: string, displayName: string, email: string): UserProfile {
  if (!state.profile || state.profile.uid !== uid) {
    state.profile = {
      uid,
      displayName: displayName || 'Demo Student',
      email: email || 'demo-student',
      createdAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    };
  }
  return state.profile;
}

export function demoLoadWorkspace(): WorkspaceData {
  return {
    materials: [...state.materials],
    notes: [...state.notes],
    quizzes: [...state.quizzes],
    attempts: [...state.attempts],
    decks: [...state.decks],
    studyPlans: [...state.studyPlans],
    tutorMessages: [...state.tutorMessages],
    coachAdvice: [...state.coachAdvice],
  };
}

export function demoSaveMaterial(
  ownerId: string,
  material: Omit<StudyMaterial, 'ownerId' | 'createdAt' | 'updatedAt'>,
): void {
  const ts = nowTimestamp();
  const full: StudyMaterial = { ...material, ownerId, createdAt: ts, updatedAt: ts };
  state.materials = [full, ...state.materials.filter((m) => m.id !== material.id)];
}

export function demoUpdateMaterialMeta(materialId: string, title: string, subject: string): void {
  state.materials = state.materials.map((m) =>
    m.id === materialId ? { ...m, title, subject, updatedAt: nowTimestamp() } : m,
  );
}

export function demoDeleteMaterial(materialId: string): void {
  state.materials = state.materials.filter((m) => m.id !== materialId);
}

export function demoSaveNote(
  ownerId: string,
  note: Omit<StudyNote, 'ownerId' | 'createdAt' | 'updatedAt'>,
): void {
  const ts = nowTimestamp();
  const full: StudyNote = { ...note, ownerId, createdAt: ts, updatedAt: ts };
  state.notes = [full, ...state.notes.filter((n) => n.id !== note.id)];
}

export function demoDeleteNote(noteId: string): void {
  state.notes = state.notes.filter((n) => n.id !== noteId);
}

export function demoSaveQuiz(
  ownerId: string,
  quiz: Omit<Quiz, 'ownerId' | 'createdAt' | 'updatedAt'>,
): void {
  const ts = nowTimestamp();
  const full: Quiz = { ...quiz, ownerId, createdAt: ts, updatedAt: ts };
  state.quizzes = [full, ...state.quizzes.filter((q) => q.id !== quiz.id)];
}

export function demoDeleteQuiz(quizId: string): void {
  state.quizzes = state.quizzes.filter((q) => q.id !== quizId);
}

export function demoSaveQuizAttempt(
  ownerId: string,
  attempt: Omit<QuizAttempt, 'ownerId' | 'createdAt'>,
): void {
  const full: QuizAttempt = { ...attempt, ownerId, createdAt: nowTimestamp() };
  state.attempts = [full, ...state.attempts.filter((a) => a.id !== attempt.id)];
}

export function demoSaveFlashcardDeck(
  ownerId: string,
  deck: Omit<FlashcardDeck, 'ownerId' | 'createdAt' | 'updatedAt'>,
): void {
  const ts = nowTimestamp();
  const full: FlashcardDeck = { ...deck, ownerId, createdAt: ts, updatedAt: ts };
  state.decks = [full, ...state.decks.filter((d) => d.id !== deck.id)];
}

export function demoUpdateFlashcardDeckCards(
  deckId: string,
  title: string,
  cards: FlashcardDeck['cards'],
): void {
  state.decks = state.decks.map((d) =>
    d.id === deckId ? { ...d, title, cards, updatedAt: nowTimestamp() } : d,
  );
}

export function demoDeleteFlashcardDeck(deckId: string): void {
  state.decks = state.decks.filter((d) => d.id !== deckId);
}

export function demoSaveStudyPlan(
  ownerId: string,
  plan: Omit<StudyPlan, 'ownerId' | 'createdAt' | 'updatedAt'>,
): void {
  const ts = nowTimestamp();
  const full: StudyPlan = { ...plan, ownerId, createdAt: ts, updatedAt: ts };
  state.studyPlans = [full, ...state.studyPlans.filter((p) => p.id !== plan.id)];
}

export function demoUpdateStudyPlanDays(
  planId: string,
  title: string,
  days: StudyPlan['days'],
): void {
  state.studyPlans = state.studyPlans.map((p) =>
    p.id === planId ? { ...p, title, days, updatedAt: nowTimestamp() } : p,
  );
}

export function demoDeleteStudyPlan(planId: string): void {
  state.studyPlans = state.studyPlans.filter((p) => p.id !== planId);
}

export function demoSaveTutorMessage(
  ownerId: string,
  msg: Omit<TutorMessage, 'ownerId' | 'createdAt'>,
): void {
  const full: TutorMessage = { ...msg, ownerId, createdAt: nowTimestamp() };
  state.tutorMessages = [full, ...state.tutorMessages.filter((m) => m.id !== msg.id)];
}

export function demoDeleteTutorMessage(messageId: string): void {
  state.tutorMessages = state.tutorMessages.filter((m) => m.id !== messageId);
}

export function demoSaveCoachAdvice(
  ownerId: string,
  advice: Omit<CoachAdvice, 'ownerId' | 'createdAt'>,
): void {
  const full: CoachAdvice = { ...advice, ownerId, createdAt: nowTimestamp() };
  state.coachAdvice = [full, ...state.coachAdvice.filter((c) => c.id !== advice.id)];
}
