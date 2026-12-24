import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  CalendarDays,
  FileText,
  HelpCircle,
  Layers,
  Target,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeTopicStats } from '../lib/analytics.ts';
import {
  formatTimestamp,
  getTimestampMs,
  type FlashcardDeck,
  type NavSection,
  type QuizAttempt,
  type StudyMaterial,
  type StudyNote,
  type StudyPlan,
} from '../types/index.ts';

const BANNER_IMAGE = '/src/assets/images/dashboard_study_banner_1798045903934.jpg';

interface DashboardViewProps {
  firstName: string;
  materials: StudyMaterial[];
  notes: StudyNote[];
  attempts: QuizAttempt[];
  decks: FlashcardDeck[];
  studyPlans: StudyPlan[];
  onOpenUpload: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenMaterial: (materialId: string) => void;
}

export function DashboardView({
  firstName,
  materials,
  notes,
  attempts,
  decks,
  studyPlans,
  onOpenUpload,
  onNavigate,
  onOpenMaterial,
}: DashboardViewProps) {
  const [imgError, setImgError] = useState(false);

  const avgScore = useMemo(() => {
    if (attempts.length === 0) return null;
    const total = attempts.reduce((sum, a) => sum + a.percentage, 0);
    return Math.round(total / attempts.length);
  }, [attempts]);

  const totalCards = useMemo(
    () => decks.reduce((sum, d) => sum + (d.cards?.length ?? 0), 0),
    [decks],
  );

  const weakTopics = useMemo(
    () => computeTopicStats(attempts).filter((t) => t.accuracy < 80).slice(0, 4),
    [attempts],
  );

  const chartData = useMemo(() => {
    return [...attempts]
      .sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt))
      .slice(-8)
      .map((a, idx) => ({
        name: `#${idx + 1}`,
        score: a.percentage,
        quiz: a.quizTitle,
      }));
  }, [attempts]);

  const recentMaterials = useMemo(
    () => [...materials].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)).slice(0, 5),
    [materials],
  );

  const activePlan = useMemo(
    () => [...studyPlans].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))[0],
    [studyPlans],
  );

  const planCompletion = useMemo(() => {
    if (!activePlan) return 0;
    const tasks = activePlan.days.flatMap((d) => d.tasks);
    if (tasks.length === 0) return 0;
    const done = tasks.filter((t) => t.completed).length;
    return Math.round((done / tasks.length) * 100);
  }, [activePlan]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-800 border border-indigo-200/40">
        {!imgError && (
          <img
            src={BANNER_IMAGE}
            alt="Minimalist blue and purple acrylic study sheets and index cards on a clean desk"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-28 mix-blend-luminosity"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-blue-950/75 via-indigo-900/65 to-violet-950/70" />
        <div className="relative z-10 px-6 py-7 sm:px-8 sm:py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Welcome back, {firstName}
            </h2>
            <p className="text-sm sm:text-base text-blue-100 mt-1.5 leading-relaxed">
              {materials.length === 0
                ? 'Upload a PDF or DOCX lecture to generate clear notes, practice quizzes, and revision flashcards.'
                : `You have ${materials.length} study ${materials.length === 1 ? 'material' : 'materials'} ready for notes, quizzes, flashcards, and personalized exam planning.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-indigo-900 bg-white rounded-lg hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Upload className="w-4 h-4 text-indigo-700" />
            Upload PDF or DOCX
          </button>
        </div>
      </section>

      {/* 4-Column KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-medium">Study Materials</span>
            <FileText className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {materials.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">PDF, DOCX & notes</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-medium">Notes & Cards</span>
            <BookMarked className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {notes.length + totalCards}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {notes.length} note sets · {totalCards} cards
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-medium">Quizzes Taken</span>
            <HelpCircle className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {attempts.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Tracked attempts</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-medium">Average Score</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {avgScore !== null ? `${avgScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {avgScore === null ? 'Take your first quiz' : avgScore >= 80 ? 'Strong pace' : 'Room to improve'}
          </p>
        </div>
      </section>

      {/* Main Analytics + Weak Topics Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Quiz Score Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">Accuracy across your recent quiz attempts</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              View Progress
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {chartData.length > 0 ? (
            <div className="h-[220px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${value}%`, 'Score']}
                    contentStyle={{
                      backgroundColor: '#fff',
                      borderColor: '#e2e8f0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fill="url(#scoreFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <TrendingUp className="w-8 h-8 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-slate-700">No quiz history yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Generate a multiple-choice quiz from any uploaded material to start tracking your score trend.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quizzes')}
                className="mt-4 px-4 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                Go to Quizzes
              </button>
            </div>
          )}
        </div>

        {/* Focus Topics & Active Study Plan */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Weak Topics to Review</h3>
                <p className="text-xs text-slate-500 mt-0.5">Topics below 80% accuracy</p>
              </div>
              <Target className="w-4 h-4 text-violet-600 shrink-0" />
            </div>

            {weakTopics.length > 0 ? (
              <div className="space-y-3">
                {weakTopics.map((topic) => (
                  <div key={topic.topic} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800 truncate pr-2">{topic.topic}</span>
                      <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                        {topic.accuracy}% · {topic.status}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          topic.accuracy < 65
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.max(6, topic.accuracy)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 leading-relaxed py-3">
                {attempts.length === 0
                  ? 'Complete a quiz and Study AI will automatically surface topics that need extra practice.'
                  : 'Great work — all tested topics are currently above 80% accuracy.'}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <CalendarDays className="w-4 h-4 text-blue-600" />
                <span>{activePlan ? activePlan.title : 'No active study plan'}</span>
              </div>
              {activePlan && (
                <span className="text-xs font-mono tabular-nums text-indigo-700">
                  {planCompletion}%
                </span>
              )}
            </div>
            {activePlan ? (
              <>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mb-3">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-violet-600 rounded-full transition-all"
                    style={{ width: `${planCompletion}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('study-plan')}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  Open Study Plan
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('study-plan')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
              >
                Create Personalized Plan
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Recent Materials + Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Study Materials</h3>
            <button
              type="button"
              onClick={() => onNavigate('materials')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {recentMaterials.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {recentMaterials.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => onOpenMaterial(mat.id)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-50 to-violet-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{mat.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate tabular-nums">
                        {mat.subject} · {mat.fileType.toUpperCase()} · {mat.wordCount.toLocaleString()} words · {formatTimestamp(mat.createdAt)}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-700">Your library is empty</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload a PDF or DOCX document to unlock notes, quizzes, and flashcards.
              </p>
              <button
                type="button"
                onClick={onOpenUpload}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
              >
                Upload First Material
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Quick Actions</h3>

          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <BookMarked className="w-4.5 h-4.5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">Generate Notes</p>
              <p className="text-xs text-slate-500">Summaries & cheat sheets</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('quizzes')}
            className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4.5 h-4.5 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">Practice Quiz</p>
              <p className="text-xs text-slate-500">MCQs with explanations</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('flashcards')}
            className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <Layers className="w-4.5 h-4.5 text-violet-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">Review Flashcards</p>
              <p className="text-xs text-slate-500">Active-recall flip decks</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tutor')}
            className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <Target className="w-4.5 h-4.5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">Ask AI Tutor</p>
              <p className="text-xs text-slate-500">Step-by-step explanations</p>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
}
