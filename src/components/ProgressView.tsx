import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeTopicStats, getRecentMisses } from '../lib/analytics.ts';
import { apiGenerateCoachAdvice } from '../lib/api.ts';
import { saveCoachAdvice } from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type CoachAdvice,
  type FlashcardDeck,
  type QuizAttempt,
} from '../types/index.ts';

interface ProgressViewProps {
  attempts: QuizAttempt[];
  decks: FlashcardDeck[];
  coachAdvice: CoachAdvice[];
  onPracticeWeakTopic: (topic: string) => void;
  onCoachSaved: () => Promise<void>;
  onGoToQuizzes: () => void;
}

export function ProgressView({
  attempts,
  decks,
  coachAdvice,
  onPracticeWeakTopic,
  onCoachSaved,
  onGoToQuizzes,
}: ProgressViewProps) {
  const [coaching, setCoaching] = useState(false);
  const [error, setError] = useState('');

  const sortedAttempts = useMemo(
    () => [...attempts].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)),
    [attempts],
  );

  const topicStats = useMemo(() => computeTopicStats(attempts), [attempts]);
  const weakTopics = useMemo(() => topicStats.filter((t) => t.accuracy < 80), [topicStats]);

  const overallAccuracy = useMemo(() => {
    const totalQ = attempts.reduce((s, a) => s + a.totalQuestions, 0);
    const totalRight = attempts.reduce((s, a) => s + a.score, 0);
    return totalQ > 0 ? Math.round((totalRight / totalQ) * 100) : 0;
  }, [attempts]);

  const masteredCards = useMemo(
    () => decks.reduce((sum, d) => sum + d.cards.filter((c) => c.mastery === 'mastered').length, 0),
    [decks],
  );

  const totalCards = useMemo(() => decks.reduce((sum, d) => sum + d.cards.length, 0), [decks]);

  const scoreTrend = useMemo(
    () =>
      [...sortedAttempts]
        .reverse()
        .slice(-12)
        .map((a, idx) => ({
          label: `Q${idx + 1}`,
          score: a.percentage,
          title: a.quizTitle,
        })),
    [sortedAttempts],
  );

  const latestAdvice = useMemo(
    () => [...coachAdvice].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))[0] ?? null,
    [coachAdvice],
  );

  const handleGenerateCoach = async () => {
    setError('');
    setCoaching(true);
    try {
      const generated = await apiGenerateCoachAdvice({
        weakTopics: (weakTopics.length > 0 ? weakTopics : topicStats.slice(0, 5)).map((t) => ({
          topic: t.topic,
          accuracy: t.accuracy,
          missed: t.missed,
          attempts: t.total,
        })),
        recentMisses: getRecentMisses(sortedAttempts, 10),
        overallAccuracy,
        totalQuizzes: attempts.length,
      });

      await saveCoachAdvice({
        id: generateDocId('coach'),
        summary: generated.summary,
        recommendations: generated.recommendations,
        studyTips: generated.studyTips,
      });
      await onCoachSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate improvement suggestions.');
    } finally {
      setCoaching(false);
    }
  };

  if (attempts.length === 0) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
        <BarChart3 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-900">Complete a quiz to unlock progress insights</h3>
        <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
          Study AI tracks your quiz scores, calculates topic-by-topic accuracy, pinpoints weak areas, and suggests targeted improvements.
        </p>
        <button
          type="button"
          onClick={onGoToQuizzes}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
        >
          Take a Practice Quiz
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Overall Accuracy</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">{overallAccuracy}%</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">Across {attempts.length} quizzes</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Topics Tracked</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">{topicStats.length}</p>
          <p className="text-xs text-slate-500 mt-1">Evaluated from answers</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Weak Topics</p>
          <p className="text-2xl sm:text-3xl font-bold text-rose-700 tabular-nums">{weakTopics.length}</p>
          <p className="text-xs text-slate-500 mt-1">Below 80% accuracy</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Cards Mastered</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {masteredCards}
            <span className="text-base font-normal text-slate-400">/{totalCards}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Flashcard revision</p>
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Quiz Score History</h3>
              <p className="text-xs text-slate-500 mt-0.5">Percentage score over time</p>
            </div>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scoreTrend} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Score']}
                  contentStyle={{
                    backgroundColor: '#fff',
                    borderColor: '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#6d28d9' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Accuracy by Topic</h3>
              <p className="text-xs text-slate-500 mt-0.5">Sorted from lowest to highest mastery</p>
            </div>
            <Target className="w-4 h-4 text-violet-600" />
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topicStats.slice(0, 7)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="topic"
                  width={110}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                  contentStyle={{
                    backgroundColor: '#fff',
                    borderColor: '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="accuracy" radius={[0, 6, 6, 0]}>
                  {topicStats.slice(0, 7).map((entry) => (
                    <Cell
                      key={entry.topic}
                      fill={
                        entry.accuracy < 65
                          ? '#e11d48'
                          : entry.accuracy < 85
                            ? '#d97706'
                            : '#4f46e5'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Weak Topics + AI Coach */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Topic Mastery Breakdown</h3>
              <p className="text-xs text-slate-500 mt-0.5">Practice weaker topics directly</p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {topicStats.map((t) => (
              <div key={t.topic} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{t.topic}</p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {t.correct}/{t.total} ({t.accuracy}%) ·{' '}
                    <span
                      className={
                        t.status === 'Needs Focus'
                          ? 'text-rose-700 font-medium'
                          : t.status === 'Developing'
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700 font-medium'
                      }
                    >
                      {t.status}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPracticeWeakTopic(t.topic)}
                  className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  Practice
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* AI Improvement Suggestions */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">AI Improvement Coach</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Personalized feedback based on your actual missed questions
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateCoach}
              disabled={coaching}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {coaching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {coaching ? 'Analyzing...' : latestAdvice ? 'Refresh Advice' : 'Get Improvement Plan'}
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {latestAdvice ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">{latestAdvice.summary}</p>

              <div className="space-y-3">
                {(latestAdvice.recommendations ?? []).map((rec, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        {rec.topic}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPracticeWeakTopic(rec.topic)}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
                      >
                        Drill Topic →
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">Gap: </span>
                      {rec.issue}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">Quick refresher: </span>
                      {rec.quickExplanation}
                    </p>
                    <p className="text-xs text-indigo-800 leading-relaxed">
                      <span className="font-semibold">Next step: </span>
                      {rec.actionStep}
                    </p>
                  </div>
                ))}
              </div>

              {latestAdvice.studyTips?.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-900">Recommended Study Habits</p>
                  <ul className="space-y-1.5">
                    {latestAdvice.studyTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl">
              <p className="text-sm font-medium text-slate-700">Ready to diagnose your weak spots</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Click Get Improvement Plan to let Gemini review your missed quiz questions and suggest focused fixes.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Attempt History Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">Attempt History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3">Quiz</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-6 py-3 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedAttempts.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-medium text-slate-900">{a.quizTitle}</td>
                  <td className="px-4 py-3 text-slate-600">{a.subject}</td>
                  <td className="px-4 py-3 text-slate-500 tabular-nums">{formatTimestamp(a.createdAt)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {a.score}/{a.totalQuestions}
                  </td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums font-semibold">
                    <span
                      className={
                        a.percentage < 65
                          ? 'text-rose-700'
                          : a.percentage < 85
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }
                    >
                      {a.percentage}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
