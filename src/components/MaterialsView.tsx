import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  FileText,
  HelpCircle,
  Layers,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatTimestamp,
  getTimestampMs,
  type FlashcardDeck,
  type Quiz,
  type StudyMaterial,
  type StudyNote,
} from '../types/index.ts';

interface MaterialsViewProps {
  materials: StudyMaterial[];
  notes: StudyNote[];
  quizzes: Quiz[];
  decks: FlashcardDeck[];
  onOpenUpload: () => void;
  onOpenMaterial: (materialId: string, initialTab?: 'notes' | 'quizzes' | 'flashcards' | 'tutor' | 'source') => void;
  onDeleteMaterial: (materialId: string) => Promise<void>;
}

export function MaterialsView({
  materials,
  notes,
  quizzes,
  decks,
  onOpenUpload,
  onOpenMaterial,
  onDeleteMaterial,
}: MaterialsViewProps) {
  const [search, setSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(materials.map((m) => m.subject))).sort();
    return ['All', ...unique];
  }, [materials]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...materials]
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
      .filter((m) => {
        if (selectedSubject !== 'All' && m.subject !== selectedSubject) return false;
        if (!q) return true;
        return (
          m.title.toLowerCase().includes(q) ||
          m.subject.toLowerCase().includes(q) ||
          m.fileName.toLowerCase().includes(q)
        );
      });
  }, [materials, search, selectedSubject]);

  const handleDelete = async (mat: StudyMaterial) => {
    if (deletingId) return;
    setError('');
    setDeletingId(mat.id);
    try {
      await onDeleteMaterial(mat.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete material. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Study Materials</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload PDF or DOCX documents and turn them into notes, quizzes, and flashcards.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 transition-all cursor-pointer whitespace-nowrap self-start sm:self-center"
        >
          <Upload className="w-4 h-4" />
          Upload PDF / DOCX
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Filters */}
      {materials.length > 0 && (
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, subject, or filename..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {subjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedSubject === subj
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* List */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((mat) => {
            const noteCount = notes.filter((n) => n.materialId === mat.id).length;
            const quizCount = quizzes.filter((q) => q.materialId === mat.id).length;
            const deckCount = decks.filter((d) => d.materialId === mat.id).length;

            return (
              <div
                key={mat.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <button
                      type="button"
                      onClick={() => onOpenMaterial(mat.id, 'notes')}
                      className="text-left min-w-0 cursor-pointer group"
                    >
                      <p className="text-xs font-medium text-indigo-600 mb-1">
                        {mat.subject} · {mat.fileType.toUpperCase()}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors line-clamp-2">
                        {mat.title}
                      </h3>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(mat)}
                      disabled={deletingId === mat.id}
                      aria-label={`Delete ${mat.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed mt-2">
                    {mat.previewText || mat.extractedText.slice(0, 180)}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="text-xs text-slate-500 tabular-nums">
                    {mat.wordCount.toLocaleString()} words · {formatTimestamp(mat.createdAt)}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenMaterial(mat.id, 'notes')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookMarked className="w-3.5 h-3.5" />
                        Notes ({noteCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMaterial(mat.id, 'quizzes')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        Quiz ({quizCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMaterial(mat.id, 'flashcards')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Cards ({deckCount})
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-50 to-violet-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {materials.length === 0 ? 'No study materials uploaded yet' : 'No matching materials'}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-sm mx-auto">
            {materials.length === 0
              ? 'Upload your first PDF lecture, Word document, or pasted notes to get started.'
              : 'Try adjusting your search or subject filter.'}
          </p>
          {materials.length === 0 && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
            >
              Upload Material
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
