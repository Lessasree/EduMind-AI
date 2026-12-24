import { useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  FileText,
  HelpCircle,
  Layers,
  MessageSquareText,
} from 'lucide-react';
import {
  formatTimestamp,
  type FlashcardDeck,
  type Quiz,
  type QuizAttempt,
  type StudyMaterial,
  type StudyNote,
  type TutorMessage,
} from '../types/index.ts';
import { NotesView } from './NotesView.tsx';
import { QuizzesView } from './QuizzesView.tsx';
import { FlashcardsView } from './FlashcardsView.tsx';
import { TutorView } from './TutorView.tsx';

export type MaterialTab = 'notes' | 'quizzes' | 'flashcards' | 'tutor' | 'source';

interface MaterialDetailViewProps {
  material: StudyMaterial;
  initialTab?: MaterialTab;
  materials: StudyMaterial[];
  notes: StudyNote[];
  quizzes: Quiz[];
  attempts: QuizAttempt[];
  decks: FlashcardDeck[];
  tutorMessages: TutorMessage[];
  onBack: () => void;
  onWorkspaceChanged: () => Promise<void>;
  onOpenUpload: () => void;
}

const TABS: Array<{
  id: MaterialTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'notes', label: 'Notes & Summary', icon: BookMarked },
  { id: 'quizzes', label: 'Quizzes', icon: HelpCircle },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'tutor', label: 'Ask Tutor', icon: MessageSquareText },
  { id: 'source', label: 'Extracted Text', icon: FileText },
];

export function MaterialDetailView({
  material,
  initialTab = 'notes',
  materials,
  notes,
  quizzes,
  attempts,
  decks,
  tutorMessages,
  onBack,
  onWorkspaceChanged,
  onOpenUpload,
}: MaterialDetailViewProps) {
  const [tab, setTab] = useState<MaterialTab>(initialTab);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          All Materials
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-indigo-600">
              {material.subject} · {material.fileType.toUpperCase()} · {material.wordCount.toLocaleString()} words · {formatTimestamp(material.createdAt)}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
              {material.title}
            </h2>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full w-fit">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'notes' && (
        <NotesView
          materials={materials}
          notes={notes}
          preselectedMaterialId={material.id}
          onNotesChanged={onWorkspaceChanged}
          onOpenUpload={onOpenUpload}
        />
      )}

      {tab === 'quizzes' && (
        <QuizzesView
          materials={materials}
          quizzes={quizzes}
          attempts={attempts}
          preselectedMaterialId={material.id}
          onQuizzesChanged={onWorkspaceChanged}
          onOpenUpload={onOpenUpload}
        />
      )}

      {tab === 'flashcards' && (
        <FlashcardsView
          materials={materials}
          decks={decks}
          preselectedMaterialId={material.id}
          onDecksChanged={onWorkspaceChanged}
          onOpenUpload={onOpenUpload}
        />
      )}

      {tab === 'tutor' && (
        <TutorView
          materials={materials}
          messages={tutorMessages}
          preselectedMaterialId={material.id}
          onMessagesChanged={onWorkspaceChanged}
        />
      )}

      {tab === 'source' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Extracted Content</h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {material.fileName}
            </span>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 leading-relaxed max-h-[600px] overflow-y-auto">
            {material.extractedText}
          </pre>
        </div>
      )}
    </div>
  );
}
