import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { getDemoSession } from './demoSession.ts';
import {
  demoDeleteFlashcardDeck,
  demoDeleteMaterial,
  demoDeleteNote,
  demoDeleteQuiz,
  demoDeleteStudyPlan,
  demoDeleteTutorMessage,
  demoEnsureProfile,
  demoLoadWorkspace,
  demoSaveCoachAdvice,
  demoSaveFlashcardDeck,
  demoSaveMaterial,
  demoSaveNote,
  demoSaveQuiz,
  demoSaveQuizAttempt,
  demoSaveStudyPlan,
  demoSaveTutorMessage,
  demoUpdateFlashcardDeckCards,
  demoUpdateMaterialMeta,
  demoUpdateStudyPlanDays,
} from './demoStore.ts';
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

function requireUid(): string {
  const demo = getDemoSession();
  if (demo?.user?.uid) return demo.user.uid;
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to access your study workspace.');
  return uid;
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  if (getDemoSession()) {
    return demoEnsureProfile(uid, displayName, email);
  }
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanName = (displayName || email.split('@')[0] || 'Student').slice(0, 120);
    const profile: UserProfile = {
      uid,
      displayName: cleanName,
      email: email.slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function listOwned<T>(subcollection: string, maxItems = 100): Promise<T[]> {
  const uid = requireUid();
  const path = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('ownerId', '==', uid),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface WorkspaceData {
  materials: StudyMaterial[];
  notes: StudyNote[];
  quizzes: Quiz[];
  attempts: QuizAttempt[];
  decks: FlashcardDeck[];
  studyPlans: StudyPlan[];
  tutorMessages: TutorMessage[];
  coachAdvice: CoachAdvice[];
}

export async function loadWorkspaceData(): Promise<WorkspaceData> {
  if (getDemoSession()) {
    return demoLoadWorkspace();
  }
  const [materials, notes, quizzes, attempts, decks, studyPlans, tutorMessages, coachAdvice] =
    await Promise.all([
      listOwned<StudyMaterial>('materials', 100),
      listOwned<StudyNote>('notes', 100),
      listOwned<Quiz>('quizzes', 100),
      listOwned<QuizAttempt>('quizAttempts', 150),
      listOwned<FlashcardDeck>('flashcardDecks', 100),
      listOwned<StudyPlan>('studyPlans', 30),
      listOwned<TutorMessage>('tutorMessages', 100),
      listOwned<CoachAdvice>('coachAdvice', 10),
    ]);

  return {
    materials,
    notes,
    quizzes,
    attempts,
    decks,
    studyPlans,
    tutorMessages,
    coachAdvice,
  };
}

export async function saveMaterial(
  material: Omit<StudyMaterial, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveMaterial(demo.user.uid, material);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/materials/${material.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'materials', material.id), {
      ...material,
      ownerId: uid,
      title: material.title.slice(0, 200),
      subject: material.subject.slice(0, 80),
      fileName: material.fileName.slice(0, 255),
      extractedText: material.extractedText.slice(0, 80000),
      previewText: material.previewText.slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaterialMeta(
  materialId: string,
  title: string,
  subject: string,
): Promise<void> {
  if (getDemoSession()) {
    demoUpdateMaterialMeta(materialId, title, subject);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/materials/${materialId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'materials', materialId), {
      title: title.slice(0, 200),
      subject: subject.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterial(materialId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteMaterial(materialId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveNote(
  note: Omit<StudyNote, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveNote(demo.user.uid, note);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/notes/${note.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', note.id), {
      ...note,
      ownerId: uid,
      materialTitle: note.materialTitle.slice(0, 200),
      subject: note.subject.slice(0, 80),
      summary: note.summary.slice(0, 4000),
      sections: note.sections.slice(0, 30),
      keyTerms: note.keyTerms.slice(0, 50),
      examTips: note.examTips.slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteNote(noteId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveQuiz(
  quiz: Omit<Quiz, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveQuiz(demo.user.uid, { ...quiz, questions: quiz.questions.slice(0, 50) });
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/quizzes/${quiz.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: quiz.id,
      ownerId: uid,
      materialId: quiz.materialId,
      materialTitle: quiz.materialTitle.slice(0, 200),
      subject: quiz.subject.slice(0, 80),
      title: quiz.title.slice(0, 200),
      difficulty: quiz.difficulty,
      questions: quiz.questions.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (quiz.focusTopic) {
      payload.focusTopic = quiz.focusTopic.slice(0, 120);
    }
    await setDoc(doc(db, 'users', uid, 'quizzes', quiz.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteQuiz(quizId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteQuiz(quizId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/quizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'quizzes', quizId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveQuizAttempt(
  attempt: Omit<QuizAttempt, 'ownerId' | 'createdAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveQuizAttempt(demo.user.uid, {
      ...attempt,
      answers: attempt.answers.slice(0, 50),
      topicBreakdown: attempt.topicBreakdown.slice(0, 50),
    });
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/quizAttempts/${attempt.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'quizAttempts', attempt.id), {
      ...attempt,
      ownerId: uid,
      quizTitle: attempt.quizTitle.slice(0, 200),
      subject: attempt.subject.slice(0, 80),
      answers: attempt.answers.slice(0, 50),
      topicBreakdown: attempt.topicBreakdown.slice(0, 50),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveFlashcardDeck(
  deck: Omit<FlashcardDeck, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveFlashcardDeck(demo.user.uid, { ...deck, cards: deck.cards.slice(0, 60) });
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/flashcardDecks/${deck.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'flashcardDecks', deck.id), {
      ...deck,
      ownerId: uid,
      materialTitle: deck.materialTitle.slice(0, 200),
      subject: deck.subject.slice(0, 80),
      title: deck.title.slice(0, 200),
      cards: deck.cards.slice(0, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFlashcardDeckCards(
  deckId: string,
  title: string,
  cards: FlashcardDeck['cards'],
): Promise<void> {
  if (getDemoSession()) {
    demoUpdateFlashcardDeckCards(deckId, title, cards.slice(0, 60));
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/flashcardDecks/${deckId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcardDecks', deckId), {
      title: title.slice(0, 200),
      cards: cards.slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFlashcardDeck(deckId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteFlashcardDeck(deckId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/flashcardDecks/${deckId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcardDecks', deckId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStudyPlan(
  plan: Omit<StudyPlan, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveStudyPlan(demo.user.uid, plan);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/studyPlans/${plan.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studyPlans', plan.id), {
      ...plan,
      ownerId: uid,
      title: plan.title.slice(0, 200),
      goal: plan.goal.slice(0, 400),
      overview: plan.overview.slice(0, 2000),
      focusTopics: plan.focusTopics.slice(0, 20),
      materialTitles: plan.materialTitles.slice(0, 20),
      days: plan.days.slice(0, 31),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudyPlanDays(
  planId: string,
  title: string,
  days: StudyPlan['days'],
): Promise<void> {
  if (getDemoSession()) {
    demoUpdateStudyPlanDays(planId, title, days);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/studyPlans/${planId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studyPlans', planId), {
      title: title.slice(0, 200),
      days: days.slice(0, 31),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyPlan(planId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteStudyPlan(planId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/studyPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTutorMessage(
  msg: Omit<TutorMessage, 'ownerId' | 'createdAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveTutorMessage(demo.user.uid, msg);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/tutorMessages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tutorMessages', msg.id), {
      ...msg,
      ownerId: uid,
      materialId: msg.materialId.slice(0, 128),
      materialTitle: msg.materialTitle.slice(0, 200),
      question: msg.question.slice(0, 2000),
      directAnswer: msg.directAnswer.slice(0, 3000),
      explanation: msg.explanation.slice(0, 6000),
      analogy: msg.analogy.slice(0, 1500),
      keyTakeaway: msg.keyTakeaway.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTutorMessage(messageId: string): Promise<void> {
  if (getDemoSession()) {
    demoDeleteTutorMessage(messageId);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/tutorMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tutorMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCoachAdvice(
  advice: Omit<CoachAdvice, 'ownerId' | 'createdAt'>,
): Promise<void> {
  const demo = getDemoSession();
  if (demo) {
    demoSaveCoachAdvice(demo.user.uid, advice);
    return;
  }
  const uid = requireUid();
  const path = `users/${uid}/coachAdvice/${advice.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'coachAdvice', advice.id), {
      ...advice,
      ownerId: uid,
      summary: advice.summary.slice(0, 2000),
      recommendations: advice.recommendations.slice(0, 15),
      studyTips: advice.studyTips.slice(0, 15),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
