import { useMemo, useState } from 'react';
import { BookMarked, Lightbulb, Loader2, Plus, Trash2 } from 'lucide-react';
import { apiGenerateNotes } from '../lib/api.ts';
import { deleteNote, saveNote } from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type NoteDepth,
  type StudyMaterial,
  type StudyNote,
} from '../types/index.ts';

interface NotesViewProps {
  materials: StudyMaterial[];
  notes: StudyNote[];
  preselectedMaterialId?: string;
  onNotesChanged: () => Promise<void>;
  onOpenUpload: () => void;
}

export function NotesView({
  materials,
  notes,
  preselectedMaterialId,
  onNotesChanged,
  onOpenUpload,
}: NotesViewProps) {
  const [selectedMaterialId, setSelectedMaterialId] = useState(
    preselectedMaterialId || materials[0]?.id || '',
  );
  const [depth, setDepth] = useState<NoteDepth>('detailed');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string>('');

  const scopedNotes = useMemo(() => {
    const sorted = [...notes].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
    if (preselectedMaterialId) {
      return sorted.filter((n) => n.materialId === preselectedMaterialId);
    }
    return sorted;
  }, [notes, preselectedMaterialId]);

  const activeNote = useMemo(() => {
    if (activeNoteId) {
      const found = scopedNotes.find((n) => n.id === activeNoteId);
      if (found) return found;
    }
    return scopedNotes[0] ?? null;
  }, [scopedNotes, activeNoteId]);

  const resolvedMaterialId =
    preselectedMaterialId ||
    (materials.some((m) => m.id === selectedMaterialId)
      ? selectedMaterialId
      : materials[0]?.id || '');

  const handleGenerate = async () => {
    setError('');
    const mat = materials.find((m) => m.id === resolvedMaterialId);
    if (!mat) {
      setError('Please upload or select a study material first.');
      return;
    }

    setGenerating(true);
    try {
      const generated = await apiGenerateNotes({
        title: mat.title,
        subject: mat.subject,
        content: mat.extractedText,
        depth,
      });
      const id = generateDocId('note');
      await saveNote({
        id,
        materialId: mat.id,
        materialTitle: mat.title,
        subject: mat.subject,
        depth,
        summary: generated.summary,
        sections: generated.sections,
        keyTerms: generated.keyTerms,
        examTips: generated.examTips,
      });
      await onNotesChanged();
      setActiveNoteId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate notes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await deleteNote(noteId);
      await onNotesChanged();
      if (activeNoteId === noteId) setActiveNoteId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete note.');
    }
  };

  if (materials.length === 0) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
        <BookMarked className="w-8 h-8 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-900">Upload material to generate notes</h3>
        <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
          Study AI turns PDFs and DOCX documents into clear summaries, structured notes, key terms, and exam tips.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
        >
          Upload PDF / DOCX
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Generator Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end gap-4">
        {!preselectedMaterialId && (
          <div className="flex-1 min-w-0">
            <label htmlFor="notes-material" className="block text-xs font-medium text-slate-700 mb-1.5">
              Source material
            </label>
            <select
              id="notes-material"
              value={resolvedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.subject})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Note style</span>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'overview', label: 'Quick Summary' },
                { id: 'detailed', label: 'Detailed Notes' },
                { id: 'cheatsheet', label: 'Exam Cheat Sheet' },
              ] as Array<{ id: NoteDepth; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDepth(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  depth === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>{generating ? 'Generating...' : 'Generate Notes'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Split Library + Reader */}
      {scopedNotes.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar List */}
          <div className="lg:col-span-4 space-y-2">
            {scopedNotes.map((n) => {
              const isSelected = activeNote?.id === n.id;
              const styleLabel =
                n.depth === 'overview'
                  ? 'Quick Summary'
                  : n.depth === 'cheatsheet'
                    ? 'Exam Cheat Sheet'
                    : 'Detailed Notes';
              return (
                <div
                  key={n.id}
                  onClick={() => setActiveNoteId(n.id)}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50/70 border-indigo-300'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-indigo-700">{styleLabel}</p>
                      <h4 className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                        {n.materialTitle}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {n.subject} · {n.sections.length} sections · {formatTimestamp(n.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(n.id);
                      }}
                      aria-label="Delete note"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Note Reader */}
          {activeNote && (
            <article className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-8">
              <header className="pb-5 border-b border-slate-100">
                <p className="text-xs font-medium text-indigo-600 mb-1.5">
                  {activeNote.subject} ·{' '}
                  {activeNote.depth === 'overview'
                    ? 'Quick Summary'
                    : activeNote.depth === 'cheatsheet'
                      ? 'Exam Cheat Sheet'
                      : 'Detailed Study Notes'}
                </p>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {activeNote.materialTitle}
                </h2>
              </header>

              {/* Executive Summary */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">Executive Summary</h3>
                <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed max-w-[72ch]">
                  {activeNote.summary}
                </p>
              </section>

              {/* Structured Sections */}
              <section className="space-y-6">
                {activeNote.sections.map((section, idx) => (
                  <div key={idx} className="pt-5 border-t border-slate-100 space-y-3">
                    <h3 className="text-base font-semibold text-slate-900">
                      {idx + 1}. {section.heading}
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed max-w-[72ch]">
                      {section.explanation}
                    </p>
                    {section.bulletPoints?.length > 0 && (
                      <ul className="space-y-1.5 pl-4 list-disc text-sm text-slate-700 leading-relaxed">
                        {section.bulletPoints.map((pt, pIdx) => (
                          <li key={pIdx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                    {section.analogy && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs sm:text-sm text-slate-700 flex items-start gap-2.5">
                        <Lightbulb className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-slate-900">Simple analogy: </span>
                          {section.analogy}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </section>

              {/* Key Terms */}
              {activeNote.keyTerms?.length > 0 && (
                <section className="pt-5 border-t border-slate-100 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Key Terms Glossary</h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {activeNote.keyTerms.map((kt, idx) => (
                      <div key={idx} className="p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4 text-sm">
                        <span className="sm:col-span-4 font-semibold text-indigo-900">{kt.term}</span>
                        <span className="sm:col-span-8 text-slate-600 leading-relaxed">{kt.definition}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Exam Tips */}
              {activeNote.examTips?.length > 0 && (
                <section className="pt-5 border-t border-slate-100 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Exam Tips & Pitfalls</h3>
                  <ul className="space-y-2 text-sm text-slate-700">
                    {activeNote.examTips.map((tip, idx) => (
                      <li key={idx} className="p-3 rounded-lg bg-blue-50/70 border border-blue-100">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </article>
          )}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <BookMarked className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No notes generated yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Pick a style above and click Generate Notes to create an easy-to-understand study guide.
          </p>
        </div>
      )}
    </div>
  );
}
