import { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { apiGenerateQuiz } from '../lib/api.ts';
import { deleteQuiz, saveQuiz } from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type Quiz,
  type QuizAttempt,
  type QuizDifficulty,
  type StudyMaterial,
} from '../types/index.ts';
import { QuizRunner } from './QuizRunner.tsx';

interface QuizzesViewProps {
  materials: StudyMaterial[];
  quizzes: Quiz[];
  attempts: QuizAttempt[];
  preselectedMaterialId?: string;
  initialFocusTopic?: string;
  onQuizzesChanged: () => Promise<void>;
  onOpenUpload: () => void;
}

export function QuizzesView({
  materials,
  quizzes,
  attempts,
  preselectedMaterialId,
  initialFocusTopic,
  onQuizzesChanged,
  onOpenUpload,
}: QuizzesViewProps) {
  const [selectedMaterialId, setSelectedMaterialId] = useState(
    preselectedMaterialId || materials[0]?.id || '',
  );
  const [questionCountInput, setQuestionCountInput] = useState('10');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [focusTopic, setFocusTopic] = useState(initialFocusTopic || '');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState<QuizAttempt | undefined>(undefined);

  useEffect(() => {
    if (initialFocusTopic) {
      setFocusTopic(initialFocusTopic);
    }
  }, [initialFocusTopic]);

  const scopedQuizzes = useMemo(() => {
    const sorted = [...quizzes].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
    if (preselectedMaterialId) {
      return sorted.filter((q) => q.materialId === preselectedMaterialId);
    }
    return sorted;
  }, [quizzes, preselectedMaterialId]);

  const resolvedMaterialId =
    preselectedMaterialId ||
    (materials.some((m) => m.id === selectedMaterialId)
      ? selectedMaterialId
      : materials[0]?.id || '');

  const handleGenerate = async () => {
    setError('');

    const rawCount = questionCountInput.trim();
    if (!rawCount || !/^\d+$/.test(rawCount)) {
      setError('Please enter a valid whole number of quiz questions (e.g., 5, 10, 15, 20, or 30).');
      return;
    }
    const parsedCount = Number(rawCount);
    if (!Number.isInteger(parsedCount) || parsedCount < 1) {
      setError('Please enter a positive whole number of at least 1 quiz question.');
      return;
    }
    if (parsedCount > 50) {
      setError('Please enter 50 or fewer questions per quiz so explanations stay fast and accurate.');
      return;
    }

    const mat = materials.find((m) => m.id === resolvedMaterialId);
    if (!mat) {
      setError('Please upload or select a study material first.');
      return;
    }

    setGenerating(true);
    try {
      const generated = await apiGenerateQuiz({
        title: mat.title,
        subject: mat.subject,
        content: mat.extractedText,
        questionCount: parsedCount,
        difficulty,
        focusTopic: focusTopic.trim() || undefined,
      });

      const id = generateDocId('quiz');
      const newQuiz: Omit<Quiz, 'ownerId' | 'createdAt' | 'updatedAt'> = {
        id,
        materialId: mat.id,
        materialTitle: mat.title,
        subject: mat.subject,
        title: generated.title,
        difficulty,
        focusTopic: focusTopic.trim() || undefined,
        questions: generated.questions,
      };
      await saveQuiz(newQuiz);
      await onQuizzesChanged();
      setReviewAttempt(undefined);
      setActiveQuiz({ ...newQuiz, ownerId: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (quizId: string) => {
    try {
      await deleteQuiz(quizId);
      await onQuizzesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete quiz.');
    }
  };

  if (activeQuiz) {
    return (
      <QuizRunner
        quiz={activeQuiz}
        initialReviewAttempt={reviewAttempt}
        onExit={() => {
          setActiveQuiz(null);
          setReviewAttempt(undefined);
        }}
        onAttemptSaved={async () => {
          await onQuizzesChanged();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Quiz Generator */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Generate New Multiple-Choice Quiz</h3>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {!preselectedMaterialId && (
            <div className="md:col-span-4">
              <label htmlFor="quiz-material" className="block text-xs font-medium text-slate-700 mb-1.5">
                Study material
              </label>
              <select
                id="quiz-material"
                value={resolvedMaterialId}
                onChange={(e) => setSelectedMaterialId(e.target.value)}
                disabled={materials.length === 0}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
              >
                {materials.length === 0 ? (
                  <option value="">Upload a study material first...</option>
                ) : (
                  materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.subject})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className={preselectedMaterialId ? 'md:col-span-4' : 'md:col-span-3'}>
            <label htmlFor="quiz-topic" className="block text-xs font-medium text-slate-700 mb-1.5">
              Focus topic (optional)
            </label>
            <input
              id="quiz-topic"
              type="text"
              value={focusTopic}
              onChange={(e) => setFocusTopic(e.target.value)}
              placeholder="e.g., Krebs Cycle"
              maxLength={120}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="quiz-count" className="block text-xs font-medium text-slate-700 mb-1.5">
              Questions (1–50)
            </label>
            <input
              id="quiz-count"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              value={questionCountInput}
              onChange={(e) => {
                setQuestionCountInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. 10"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="md:col-span-3 flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="quiz-diff" className="block text-xs font-medium text-slate-700 mb-1.5">
                Difficulty
              </label>
              <select
                id="quiz-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap disabled:opacity-60 h-[38px]"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{generating ? 'Building...' : 'Create Quiz'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Saved Quizzes Grid */}
      {scopedQuizzes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedQuizzes.map((quiz) => {
            const quizAttempts = attempts
              .filter((a) => a.quizId === quiz.id)
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
            const best =
              quizAttempts.length > 0
                ? Math.max(...quizAttempts.map((a) => a.percentage))
                : null;
            const latest = quizAttempts[0];

            return (
              <div
                key={quiz.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-indigo-600 capitalize">
                        {quiz.subject} · {quiz.difficulty}
                      </p>
                      <h4 className="text-base font-semibold text-slate-900 mt-0.5 line-clamp-2">
                        {quiz.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(quiz.id)}
                      aria-label={`Delete ${quiz.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 mt-2 tabular-nums">
                    {quiz.questions.length} questions · {formatTimestamp(quiz.createdAt)}
                    {quiz.focusTopic ? ` · Focus: ${quiz.focusTopic}` : ''}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 font-mono tabular-nums">
                    {best !== null ? `Best: ${best}%` : 'Not attempted'}
                  </span>
                  <div className="flex items-center gap-2">
                    {latest && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewAttempt(latest);
                          setActiveQuiz(quiz);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReviewAttempt(undefined);
                        setActiveQuiz(quiz);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-md hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      {latest ? 'Retake' : 'Start'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <HelpCircle className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">
            {materials.length === 0 ? 'Upload material to generate quizzes' : 'No quizzes created yet'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {materials.length === 0
              ? 'Practice with Gemini-generated multiple-choice quizzes complete with hints, answers, and detailed explanations.'
              : 'Use the generator above to build a practice quiz from your uploaded material.'}
          </p>
          {materials.length === 0 && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
            >
              Upload PDF / DOCX
            </button>
          )}
        </div>
      )}
    </div>
  );
}
