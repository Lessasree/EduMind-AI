import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { saveQuizAttempt } from '../lib/firestore.ts';
import {
  generateDocId,
  type Quiz,
  type QuizAnswerRecord,
  type QuizAttempt,
  type TopicBreakdownItem,
} from '../types/index.ts';

interface QuizRunnerProps {
  quiz: Quiz;
  initialReviewAttempt?: QuizAttempt;
  onExit: () => void;
  onAttemptSaved: (attempt: QuizAttempt) => Promise<void>;
}

export function QuizRunner({
  quiz,
  initialReviewAttempt,
  onExit,
  onAttemptSaved,
}: QuizRunnerProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reviewAttempt, setReviewAttempt] = useState<QuizAttempt | null>(
    initialReviewAttempt ?? null,
  );

  const questions = quiz.questions;
  const total = questions.length;
  const answeredCount = Object.keys(selected).length;

  const handleSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      const answers: QuizAnswerRecord[] = questions.map((q, idx) => {
        const picked = selected[idx] ?? -1;
        return {
          questionIndex: idx,
          question: q.question,
          options: q.options,
          selectedIndex: picked,
          correctIndex: q.correctIndex,
          isCorrect: picked === q.correctIndex,
          topic: q.topic || quiz.subject,
          explanation: q.explanation,
        };
      });

      const score = answers.filter((a) => a.isCorrect).length;
      const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

      const topicMap = new Map<string, { topic: string; correct: number; total: number }>();
      for (const a of answers) {
        const key = a.topic.toLowerCase();
        const prev = topicMap.get(key) ?? { topic: a.topic, correct: 0, total: 0 };
        prev.total += 1;
        if (a.isCorrect) prev.correct += 1;
        topicMap.set(key, prev);
      }

      const topicBreakdown: TopicBreakdownItem[] = Array.from(topicMap.values()).map((t) => ({
        ...t,
        accuracy: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
      }));

      const attemptId = generateDocId('att');
      const attempt: Omit<QuizAttempt, 'ownerId' | 'createdAt'> = {
        id: attemptId,
        quizId: quiz.id,
        materialId: quiz.materialId,
        quizTitle: quiz.title,
        subject: quiz.subject,
        score,
        totalQuestions: total,
        percentage,
        answers,
        topicBreakdown,
      };

      await saveQuizAttempt(attempt);
      const savedObj = { ...attempt, ownerId: '' } as QuizAttempt;
      setReviewAttempt(savedObj);
      await onAttemptSaved(savedObj);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your quiz results.');
    } finally {
      setSubmitting(false);
    }
  };

  if (reviewAttempt) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Quizzes
          </button>
          <button
            type="button"
            onClick={() => {
              setReviewAttempt(null);
              setSelected({});
              setCurrentIdx(0);
              setShowHint(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retake Quiz
          </button>
        </div>

        {/* Score Summary */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <p className="text-xs font-medium text-indigo-600 mb-1">Quiz Results · {reviewAttempt.subject}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{reviewAttempt.quizTitle}</h2>
            </div>
            <div className="sm:text-right">
              <p className="text-3xl font-bold text-slate-900 tabular-nums">{reviewAttempt.percentage}%</p>
              <p className="text-xs text-slate-500 tabular-nums">
                {reviewAttempt.score} of {reviewAttempt.totalQuestions} correct
              </p>
            </div>
          </div>

          {/* Topic Breakdown */}
          {reviewAttempt.topicBreakdown?.length > 0 && (
            <div className="pt-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Topic Accuracy</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {reviewAttempt.topicBreakdown.map((t) => (
                  <div key={t.topic} className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-800 truncate pr-2">{t.topic}</span>
                      <span className="font-mono tabular-nums text-slate-600 shrink-0">
                        {t.correct}/{t.total} ({t.accuracy}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          t.accuracy < 65
                            ? 'bg-rose-500'
                            : t.accuracy < 85
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(5, t.accuracy)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Answers & Explanations */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Answers & Explanations</h3>
          {reviewAttempt.answers.map((ans, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    Question {idx + 1} · {ans.topic}
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                    {ans.question}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                    ans.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {ans.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      Incorrect
                    </>
                  )}
                </span>
              </div>

              <div className="space-y-2">
                {ans.options.map((opt, optIdx) => {
                  const isCorrectOpt = optIdx === ans.correctIndex;
                  const isUserPick = optIdx === ans.selectedIndex;
                  let classes = 'bg-slate-50 border-slate-200 text-slate-700';
                  if (isCorrectOpt) {
                    classes = 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium';
                  } else if (isUserPick && !ans.isCorrect) {
                    classes = 'bg-rose-50 border-rose-300 text-rose-950';
                  }

                  return (
                    <div
                      key={optIdx}
                      className={`px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${classes}`}
                    >
                      <span>{opt}</span>
                      {isCorrectOpt && (
                        <span className="text-xs font-medium text-emerald-700 shrink-0">Correct answer</span>
                      )}
                      {isUserPick && !isCorrectOpt && (
                        <span className="text-xs font-medium text-rose-700 shrink-0">Your choice</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs sm:text-sm text-indigo-950 leading-relaxed">
                <span className="font-semibold">Explanation: </span>
                {ans.explanation}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const progressPct = total > 0 ? Math.round(((currentIdx + 1) / total) * 100) : 0;

  if (!currentQ) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <p className="text-sm font-medium text-slate-800">This quiz has no questions available.</p>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg cursor-pointer"
        >
          Back to Quizzes
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Quiz
        </button>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          Answered {answeredCount}/{total}
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-medium text-indigo-600 truncate">
              {quiz.title} · {quiz.difficulty}
            </span>
            <span className="font-mono tabular-nums shrink-0">
              Question {currentIdx + 1} of {total}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-600 to-violet-600 rounded-full transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">Topic: {currentQ.topic}</p>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
            {currentQ.question}
          </h2>
        </div>

        <div className="space-y-2.5">
          {currentQ.options.map((opt, optIdx) => {
            const isPicked = selected[currentIdx] === optIdx;
            const letter = String.fromCharCode(65 + optIdx);
            return (
              <button
                key={optIdx}
                type="button"
                onClick={() => setSelected((prev) => ({ ...prev, [currentIdx]: optIdx }))}
                className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                  isPicked
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 font-medium'
                    : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-md text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                    isPicked
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {letter}
                </span>
                <span className="text-sm leading-relaxed">{opt}</span>
              </button>
            );
          })}
        </div>

        {/* Hint Toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            {showHint ? 'Hide hint' : 'Need a hint?'}
          </button>
          {showHint && (
            <p className="mt-2 p-3 rounded-lg bg-violet-50 border border-violet-100 text-xs text-violet-900 leading-relaxed">
              {currentQ.hint}
            </p>
          )}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCurrentIdx((i) => Math.max(0, i - 1));
              setShowHint(false);
            }}
            disabled={currentIdx === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </button>

          {currentIdx < total - 1 ? (
            <button
              type="button"
              onClick={() => {
                setCurrentIdx((i) => Math.min(total - 1, i + 1));
                setShowHint(false);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || answeredCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Grading...' : 'Submit & See Explanations'}
            </button>
          )}
        </div>
      </div>

      {/* Question Number Dots */}
      <div className="flex flex-wrap gap-2 justify-center">
        {questions.map((_, idx) => {
          const isAnswered = selected[idx] !== undefined;
          const isCurrent = idx === currentIdx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setCurrentIdx(idx);
                setShowHint(false);
              }}
              className={`w-9 h-9 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-indigo-600 text-white'
                  : isAnswered
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
