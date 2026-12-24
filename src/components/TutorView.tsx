import React, { useMemo, useState } from 'react';
import { Lightbulb, Loader2, MessageSquareText, Send, Trash2 } from 'lucide-react';
import { apiAskTutor } from '../lib/api.ts';
import { deleteTutorMessage, saveTutorMessage } from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type StudyMaterial,
  type TutorMessage,
} from '../types/index.ts';

interface TutorViewProps {
  materials: StudyMaterial[];
  messages: TutorMessage[];
  preselectedMaterialId?: string;
  onMessagesChanged: () => Promise<void>;
}

const STARTER_PROMPTS = [
  'Explain the most difficult concept in simple words.',
  'Give me a step-by-step worked example.',
  'What mistakes do students commonly make here?',
  'Turn this topic into a quick memory trick.',
];

export function TutorView({
  materials,
  messages,
  preselectedMaterialId,
  onMessagesChanged,
}: TutorViewProps) {
  const [selectedMaterialId, setSelectedMaterialId] = useState(
    preselectedMaterialId ?? (materials[0]?.id || ''),
  );
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  const effectiveMaterialId = preselectedMaterialId ?? selectedMaterialId;
  const activeMaterial = materials.find((m) => m.id === effectiveMaterialId) ?? null;

  const visibleMessages = useMemo(() => {
    const sorted = [...messages].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
    if (preselectedMaterialId) {
      return sorted.filter((m) => m.materialId === preselectedMaterialId);
    }
    return sorted;
  }, [messages, preselectedMaterialId]);

  const ask = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || asking) return;
    setError('');
    setAsking(true);

    try {
      const history = visibleMessages.slice(0, 4).reverse().map((m) => ({
        question: m.question,
        directAnswer: m.directAnswer,
      }));

      const reply = await apiAskTutor({
        question: q,
        materialTitle: activeMaterial?.title,
        content: activeMaterial?.extractedText,
        history,
      });

      await saveTutorMessage({
        id: generateDocId('msg'),
        materialId: activeMaterial?.id || '',
        materialTitle: activeMaterial?.title || 'General Study Question',
        question: q,
        directAnswer: reply.directAnswer,
        explanation: reply.explanation,
        analogy: reply.analogy,
        keyTakeaway: reply.keyTakeaway,
      });

      setQuestion('');
      await onMessagesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to get an explanation right now.');
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTutorMessage(id);
      await onMessagesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Ask Box */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Ask Study AI Tutor</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Get direct answers, step-by-step explanations, analogies, and exam takeaways.
            </p>
          </div>
          {!preselectedMaterialId && (
            <select
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              aria-label="Context study material"
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 max-w-full sm:max-w-[240px] focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="">General question (no document)</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              activeMaterial
                ? `Ask anything about "${activeMaterial.title}"...`
                : 'Ask a study question or paste a problem...'
            }
            maxLength={2000}
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={asking || question.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{asking ? 'Explaining...' : 'Ask Tutor'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void ask(prompt)}
              disabled={asking}
              className="px-3 py-1.5 text-xs text-slate-600 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </form>

      {/* Saved Explanations */}
      {visibleMessages.length > 0 ? (
        <div className="space-y-4">
          {visibleMessages.map((msg) => (
            <article key={msg.id} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <p className="text-xs text-indigo-600 font-medium">
                    {msg.materialTitle || 'General'} · {formatTimestamp(msg.createdAt)}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">{msg.question}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(msg.id)}
                  aria-label="Delete explanation"
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                <div>
                  <p className="text-xs font-semibold text-slate-900 mb-1">Direct Answer</p>
                  <p className="text-slate-900 font-medium">{msg.directAnswer}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-900 mb-1">Step-by-Step Explanation</p>
                  <p className="whitespace-pre-line">{msg.explanation}</p>
                </div>

                {msg.analogy && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-xs sm:text-sm">
                    <Lightbulb className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-900">Think of it like: </span>
                      {msg.analogy}
                    </div>
                  </div>
                )}

                {msg.keyTakeaway && (
                  <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-100 text-xs sm:text-sm text-blue-950">
                    <span className="font-semibold">Key takeaway: </span>
                    {msg.keyTakeaway}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <MessageSquareText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No tutor explanations yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Ask a question above or click a starter prompt to get a structured answer.
          </p>
        </div>
      )}
    </div>
  );
}
