import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { computeTopicStats } from '../lib/analytics.ts';
import { apiGenerateStudyPlan } from '../lib/api.ts';
import {
  deleteStudyPlan,
  saveStudyPlan,
  updateStudyPlanDays,
} from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type QuizAttempt,
  type StudyMaterial,
  type StudyPlan,
} from '../types/index.ts';

interface StudyPlanViewProps {
  materials: StudyMaterial[];
  attempts: QuizAttempt[];
  studyPlans: StudyPlan[];
  onPlansChanged: () => Promise<void>;
}

const TASK_TYPE_LABEL: Record<string, string> = {
  notes: 'Notes',
  flashcards: 'Flashcards',
  quiz: 'Quiz',
  review: 'Weak-Topic Review',
  recall: 'Active Recall',
};

function defaultExamDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString().split('T')[0];
}

export function StudyPlanView({
  materials,
  attempts,
  studyPlans,
  onPlansChanged,
}: StudyPlanViewProps) {
  const weakTopicSuggestions = useMemo(
    () =>
      computeTopicStats(attempts)
        .filter((t) => t.accuracy < 80)
        .map((t) => t.topic)
        .slice(0, 6),
    [attempts],
  );

  const [goal, setGoal] = useState('');
  const [targetDate, setTargetDate] = useState(defaultExamDate());
  const [dailyHours, setDailyHours] = useState(2);
  const [numDays, setNumDays] = useState(5);
  const [focusTopicsInput, setFocusTopicsInput] = useState(weakTopicSuggestions.join(', '));
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>(
    materials.slice(0, 3).map((m) => m.id),
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activePlanId, setActivePlanId] = useState('');
  const [toggling, setToggling] = useState(false);

  const sortedPlans = useMemo(
    () => [...studyPlans].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)),
    [studyPlans],
  );

  const activePlan = useMemo(() => {
    if (activePlanId) {
      const found = sortedPlans.find((p) => p.id === activePlanId);
      if (found) return found;
    }
    return sortedPlans[0] ?? null;
  }, [sortedPlans, activePlanId]);

  const toggleMaterial = (id: string) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (goal.trim().length < 3) {
      setError('Please describe your study goal or upcoming exam.');
      return;
    }

    const focusTopics = focusTopicsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);

    const materialTitles = materials
      .filter((m) => selectedMaterialIds.includes(m.id))
      .map((m) => m.title)
      .slice(0, 15);

    setGenerating(true);
    try {
      const generated = await apiGenerateStudyPlan({
        goal: goal.trim(),
        targetDate,
        dailyHours,
        numDays,
        focusTopics,
        materialTitles,
      });

      const id = generateDocId('plan');
      await saveStudyPlan({
        id,
        title: generated.title,
        goal: goal.trim(),
        targetDate,
        dailyHours,
        focusTopics,
        materialTitles,
        overview: generated.overview,
        days: generated.days.map((day) => ({
          ...day,
          tasks: day.tasks.map((task) => ({ ...task, completed: false })),
        })),
      });

      await onPlansChanged();
      setActivePlanId(id);
      setGoal('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate study plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (dayNumber: number, taskId: string) => {
    if (!activePlan || toggling) return;
    setError('');
    setToggling(true);
    try {
      const updatedDays = activePlan.days.map((day) => {
        if (day.dayNumber !== dayNumber) return day;
        return {
          ...day,
          tasks: day.tasks.map((task) =>
            task.id === taskId ? { ...task, completed: !task.completed } : task,
          ),
        };
      });
      await updateStudyPlanDays(activePlan.id, activePlan.title, updatedDays);
      await onPlansChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task status.');
    } finally {
      setToggling(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    try {
      await deleteStudyPlan(planId);
      await onPlansChanged();
      if (activePlanId === planId) setActivePlanId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete study plan.');
    }
  };

  const completion = useMemo(() => {
    if (!activePlan) return { done: 0, total: 0, pct: 0 };
    const tasks = activePlan.days.flatMap((d) => d.tasks);
    const done = tasks.filter((t) => t.completed).length;
    return {
      done,
      total: tasks.length,
      pct: tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0,
    };
  }, [activePlan]);

  return (
    <div className="space-y-6">
      {/* Builder Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">Create Personalized Study Plan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gemini builds a realistic day-by-day schedule balancing your materials, weak topics, and daily study time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6">
            <label htmlFor="plan-goal" className="block text-xs font-medium text-slate-700 mb-1.5">
              Exam or learning goal
            </label>
            <input
              id="plan-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Prepare for Biology Midterm covering Chapters 1–4"
              required
              maxLength={400}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="plan-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Target date
            </label>
            <input
              id="plan-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="plan-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
              Hours / day
            </label>
            <select
              id="plan-hours"
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              <option value={0.5}>0.5 hrs</option>
              <option value={1}>1 hr</option>
              <option value={1.5}>1.5 hrs</option>
              <option value={2}>2 hrs</option>
              <option value={3}>3 hrs</option>
              <option value={4}>4 hrs</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="plan-days" className="block text-xs font-medium text-slate-700 mb-1.5">
              Schedule length
            </label>
            <select
              id="plan-days"
              value={numDays}
              onChange={(e) => setNumDays(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              <option value={3}>3 days</option>
              <option value={5}>5 days</option>
              <option value={7}>7 days</option>
              <option value={10}>10 days</option>
              <option value={14}>14 days</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="plan-focus" className="block text-xs font-medium text-slate-700 mb-1.5">
              Priority / weak topics (comma separated)
            </label>
            <input
              id="plan-focus"
              type="text"
              value={focusTopicsInput}
              onChange={(e) => setFocusTopicsInput(e.target.value)}
              placeholder="e.g., Cellular Respiration, Mitosis, Enzymes"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          {materials.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Include materials ({selectedMaterialIds.length} selected)
              </span>
              <div className="flex flex-wrap gap-2 max-h-20 overflow-y-auto">
                {materials.map((m) => {
                  const active = selectedMaterialIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMaterial(m.id)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {m.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{generating ? 'Building schedule...' : 'Generate Study Plan'}</span>
          </button>
        </div>
      </form>

      {/* Active Plan & Sidebar */}
      {sortedPlans.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2">
            {sortedPlans.map((plan) => {
              const isSelected = activePlan?.id === plan.id;
              const allTasks = plan.days.flatMap((d) => d.tasks);
              const done = allTasks.filter((t) => t.completed).length;
              return (
                <div
                  key={plan.id}
                  onClick={() => setActivePlanId(plan.id)}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50/70 border-indigo-300'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900 truncate">{plan.title}</h4>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {plan.days.length} days · {done}/{allTasks.length} tasks done · Target {plan.targetDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeletePlan(plan.id);
                      }}
                      aria-label="Delete study plan"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {activePlan && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="pb-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-indigo-600 tabular-nums">
                      Target {activePlan.targetDate} · {activePlan.dailyHours} hrs/day · Created{' '}
                      {formatTimestamp(activePlan.createdAt)}
                    </p>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">{activePlan.title}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{completion.pct}%</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {completion.done} of {completion.total} complete
                    </p>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-violet-600 rounded-full transition-all"
                    style={{ width: `${completion.pct}%` }}
                  />
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{activePlan.overview}</p>
              </div>

              <div className="space-y-5">
                {activePlan.days.map((day) => {
                  const dayDone = day.tasks.filter((t) => t.completed).length;
                  return (
                    <div key={day.dayNumber} className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">
                          {day.label}: {day.theme}
                        </h4>
                        <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                          {dayDone}/{day.tasks.length} · ~{day.totalMinutes} min
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {day.tasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => handleToggleTask(day.dayNumber, task.id)}
                            className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                              task.completed ? 'bg-slate-50/80' : 'bg-white hover:bg-indigo-50/30'
                            }`}
                          >
                            {task.completed ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span
                                  className={`text-sm font-medium ${
                                    task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                                  }`}
                                >
                                  {task.title}
                                </span>
                                <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                                  {TASK_TYPE_LABEL[task.type] || task.type} · {task.durationMinutes} min
                                </span>
                              </div>
                              <p
                                className={`text-xs mt-1 leading-relaxed ${
                                  task.completed ? 'text-slate-400' : 'text-slate-600'
                                }`}
                              >
                                {task.detail}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No study plans yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Enter your exam goal and daily availability above to generate your personalized schedule.
          </p>
        </div>
      )}
    </div>
  );
}
