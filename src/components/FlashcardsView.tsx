import { useMemo, useState } from 'react';
import { Layers, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { apiGenerateFlashcards } from '../lib/api.ts';
import { deleteFlashcardDeck, saveFlashcardDeck } from '../lib/firestore.ts';
import {
  formatTimestamp,
  generateDocId,
  getTimestampMs,
  type FlashcardDeck,
  type StudyMaterial,
} from '../types/index.ts';
import { FlashcardPlayer } from './FlashcardPlayer.tsx';

interface FlashcardsViewProps {
  materials: StudyMaterial[];
  decks: FlashcardDeck[];
  preselectedMaterialId?: string;
  onDecksChanged: () => Promise<void>;
  onOpenUpload: () => void;
}

export function FlashcardsView({
  materials,
  decks,
  preselectedMaterialId,
  onDecksChanged,
  onOpenUpload,
}: FlashcardsViewProps) {
  const [selectedMaterialId, setSelectedMaterialId] = useState(
    preselectedMaterialId || materials[0]?.id || '',
  );
  const [cardCountInput, setCardCountInput] = useState('10');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(null);

  const scopedDecks = useMemo(() => {
    const sorted = [...decks].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
    if (preselectedMaterialId) {
      return sorted.filter((d) => d.materialId === preselectedMaterialId);
    }
    return sorted;
  }, [decks, preselectedMaterialId]);

  const resolvedMaterialId =
    preselectedMaterialId ||
    (materials.some((m) => m.id === selectedMaterialId)
      ? selectedMaterialId
      : materials[0]?.id || '');

  const handleGenerate = async () => {
    setError('');

    const rawCount = cardCountInput.trim();
    if (!rawCount || !/^\d+$/.test(rawCount)) {
      setError('Please enter a valid whole number of flashcards (e.g., 5, 10, 15, 20, or 30).');
      return;
    }
    const parsedCount = Number(rawCount);
    if (!Number.isInteger(parsedCount) || parsedCount < 1) {
      setError('Please enter a positive whole number of at least 1 flashcard.');
      return;
    }
    if (parsedCount > 50) {
      setError('Please enter 50 or fewer flashcards per deck so generation stays fast and accurate.');
      return;
    }

    const mat = materials.find((m) => m.id === resolvedMaterialId);
    if (!mat) {
      setError('Please upload or select a study material first.');
      return;
    }

    setGenerating(true);
    try {
      const generated = await apiGenerateFlashcards({
        title: mat.title,
        subject: mat.subject,
        content: mat.extractedText,
        cardCount: parsedCount,
      });

      const id = generateDocId('deck');
      const newDeck: Omit<FlashcardDeck, 'ownerId' | 'createdAt' | 'updatedAt'> = {
        id,
        materialId: mat.id,
        materialTitle: mat.title,
        subject: mat.subject,
        title: generated.title,
        cards: generated.cards.map((c) => ({
          id: generateDocId('fc'),
          front: c.front,
          back: c.back,
          tip: c.tip,
          topic: c.topic,
          mastery: 'new' as const,
        })),
      };

      await saveFlashcardDeck(newDeck);
      await onDecksChanged();
      setActiveDeck({ ...newDeck, ownerId: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (deckId: string) => {
    try {
      await deleteFlashcardDeck(deckId);
      await onDecksChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete deck.');
    }
  };

  if (activeDeck) {
    return (
      <FlashcardPlayer
        deck={activeDeck}
        onExit={() => setActiveDeck(null)}
        onDeckUpdated={onDecksChanged}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Generator Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-4">
        {!preselectedMaterialId && (
          <div className="flex-1 min-w-0">
            <label htmlFor="fc-material" className="block text-xs font-medium text-slate-700 mb-1.5">
              Source material
            </label>
            <select
              id="fc-material"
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

        <div className="sm:w-44">
          <label htmlFor="fc-count" className="block text-xs font-medium text-slate-700 mb-1.5">
            Flashcards (1–50)
          </label>
          <input
            id="fc-count"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            step={1}
            value={cardCountInput}
            onChange={(e) => {
              setCardCountInput(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. 10"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer whitespace-nowrap disabled:opacity-60 h-[38px]"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>{generating ? 'Creating...' : 'Generate Deck'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Decks Grid */}
      {scopedDecks.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedDecks.map((deck) => {
            const total = deck.cards.length;
            const mastered = deck.cards.filter((c) => c.mastery === 'mastered').length;
            const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

            return (
              <div
                key={deck.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-indigo-600">{deck.subject}</p>
                      <h4 className="text-base font-semibold text-slate-900 mt-0.5 line-clamp-2">
                        {deck.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(deck.id)}
                      aria-label={`Delete ${deck.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                    {total} cards · {formatTimestamp(deck.createdAt)}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600">Mastery</span>
                      <span className="font-mono tabular-nums text-slate-800">
                        {mastered}/{total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-600 to-violet-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDeck(deck)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Study Flashcards
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <Layers className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">
            {materials.length === 0 ? 'Upload material to create flashcards' : 'No flashcard decks yet'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {materials.length === 0
              ? 'Generate active-recall flashcards for fast revision and track mastery card by card.'
              : 'Generate your first active-recall deck from any uploaded material above.'}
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
