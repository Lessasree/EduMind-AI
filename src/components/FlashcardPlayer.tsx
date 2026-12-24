import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { updateFlashcardDeckCards } from '../lib/firestore.ts';
import {
  generateDocId,
  type CardMastery,
  type Flashcard,
  type FlashcardDeck,
} from '../types/index.ts';

interface FlashcardPlayerProps {
  deck: FlashcardDeck;
  onExit: () => void;
  onDeckUpdated: () => Promise<void>;
}

export function FlashcardPlayer({ deck, onExit, onDeckUpdated }: FlashcardPlayerProps) {
  const [cards, setCards] = useState<Flashcard[]>(deck.cards);
  const [filterDue, setFilterDue] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newTip, setNewTip] = useState('');
  const [error, setError] = useState('');

  const visibleCards = useMemo(() => {
    if (!filterDue) return cards;
    return cards.filter((c) => c.mastery === 'new' || c.mastery === 'review');
  }, [cards, filterDue]);

  const safeIndex = visibleCards.length > 0 ? Math.min(index, visibleCards.length - 1) : 0;
  const activeCard = visibleCards[safeIndex] ?? null;

  const stats = useMemo(() => {
    const mastered = cards.filter((c) => c.mastery === 'mastered').length;
    const review = cards.filter((c) => c.mastery === 'review').length;
    return { mastered, review, total: cards.length };
  }, [cards]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.code === 'ArrowRight') {
        setFlipped(false);
        setIndex((i) => Math.min(visibleCards.length - 1, i + 1));
      } else if (e.code === 'ArrowLeft') {
        setFlipped(false);
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [visibleCards.length]);

  const persistCards = async (updated: Flashcard[]): Promise<boolean> => {
    const previous = cards;
    setError('');
    setCards(updated);
    setSaving(true);
    try {
      await updateFlashcardDeckCards(deck.id, deck.title, updated);
      await onDeckUpdated();
      return true;
    } catch (err) {
      setCards(previous);
      setError(err instanceof Error ? err.message : 'Could not save flashcard changes. Please try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleRate = async (mastery: CardMastery) => {
    if (!activeCard) return;
    const updated = cards.map((c) => (c.id === activeCard.id ? { ...c, mastery } : c));
    const ok = await persistCards(updated);
    if (!ok) return;
    setFlipped(false);
    if (safeIndex < visibleCards.length - 1) {
      setIndex(safeIndex + 1);
    }
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!newFront.trim() || !newBack.trim()) return;
    if (cards.length >= 60) {
      setError('A deck can hold up to 60 flashcards. Remove a card before adding another.');
      return;
    }
    const card: Flashcard = {
      id: generateDocId('fc'),
      front: newFront.trim().slice(0, 400),
      back: newBack.trim().slice(0, 800),
      tip: newTip.trim().slice(0, 400),
      topic: deck.subject,
      mastery: 'new',
    };
    const updated = [...cards, card];
    const ok = await persistCards(updated);
    if (!ok) return;
    setNewFront('');
    setNewBack('');
    setNewTip('');
    setShowAdd(false);
  };

  const handleDeleteCurrent = async () => {
    if (!activeCard || cards.length <= 1) return;
    const updated = cards.filter((c) => c.id !== activeCard.id);
    const ok = await persistCards(updated);
    if (!ok) return;
    setFlipped(false);
    setIndex(Math.max(0, safeIndex - 1));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Decks
        </button>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setFilterDue(false);
                setIndex(0);
                setFlipped(false);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                !filterDue ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterDue(true);
                setIndex(0);
                setFlipped(false);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                filterDue ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Due / Review ({cards.filter((c) => c.mastery === 'new' || c.mastery === 'review').length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Card
          </button>
        </div>
      </div>

      {/* Add Card Form */}
      {showAdd && (
        <form
          onSubmit={handleAddCard}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <h4 className="text-sm font-semibold text-slate-900">Create Custom Flashcard</h4>
          <input
            type="text"
            value={newFront}
            onChange={(e) => setNewFront(e.target.value)}
            placeholder="Front (Question or term)"
            required
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
          <textarea
            value={newBack}
            onChange={(e) => setNewBack(e.target.value)}
            placeholder="Back (Concise answer)"
            required
            rows={2}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-none"
          />
          <input
            type="text"
            value={newTip}
            onChange={(e) => setNewTip(e.target.value)}
            placeholder="Memory tip or example (optional)"
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg cursor-pointer"
            >
              Save Card
            </button>
          </div>
        </form>
      )}

      {/* Error Banner */}
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Header Metadata */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <div>
          <span className="font-semibold text-slate-900 text-sm mr-2">{deck.title}</span>
          <span>{deck.subject}</span>
        </div>
        <span className="font-mono tabular-nums">
          Mastered: {stats.mastered}/{stats.total}
        </span>
      </div>

      {/* 3D Flip Card Stage */}
      {activeCard ? (
        <>
          <div
            onClick={() => setFlipped((f) => !f)}
            className="perspective-1200 w-full cursor-pointer select-none"
            role="button"
            tabIndex={0}
            aria-label="Flip flashcard"
            onKeyDown={(e) => {
              if (e.key === 'Enter') setFlipped((f) => !f);
            }}
          >
            <div
              className={`flashcard-inner transform-style-3d relative w-full min-h-[300px] sm:min-h-[340px] transition-transform duration-500 ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="backface-hidden absolute inset-0 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Question · {activeCard.topic}</span>
                  <span className="font-mono tabular-nums">
                    {safeIndex + 1} / {visibleCards.length}
                  </span>
                </div>

                <p className="text-xl sm:text-2xl font-semibold text-slate-900 text-center leading-snug max-w-xl mx-auto">
                  {activeCard.front}
                </p>

                <div className="flex items-center justify-center gap-1.5 text-xs text-indigo-600 font-medium">
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Click or press Space to reveal answer</span>
                </div>
              </div>

              {/* Back */}
              <div className="backface-hidden rotate-y-180 absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-violet-50 border border-indigo-200 rounded-2xl p-8 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-indigo-700 font-medium">
                  <span>Answer · {activeCard.topic}</span>
                  <span className="capitalize">{activeCard.mastery}</span>
                </div>

                <div className="text-center max-w-xl mx-auto space-y-4">
                  <p className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed">
                    {activeCard.back}
                  </p>
                  {activeCard.tip && (
                    <p className="text-xs sm:text-sm text-indigo-800 bg-white/80 border border-indigo-100 rounded-lg px-4 py-2.5">
                      <span className="font-semibold">Tip: </span>
                      {activeCard.tip}
                    </p>
                  )}
                </div>

                <div className="text-center text-xs text-slate-500">
                  Rate how well you remembered this card below
                </div>
              </div>
            </div>
          </div>

          {/* Mastery Rating Controls */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handleRate('review')}
              disabled={saving}
              className="py-3 px-4 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Needs Review
            </button>
            <button
              type="button"
              onClick={() => handleRate('familiar')}
              disabled={saving}
              className="py-3 px-4 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Familiar
            </button>
            <button
              type="button"
              onClick={() => handleRate('mastered')}
              disabled={saving}
              className="py-3 px-4 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              Mastered
            </button>
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setIndex((i) => Math.max(0, i - 1));
              }}
              disabled={safeIndex === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous
            </button>

            {cards.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteCurrent}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove card
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setIndex((i) => Math.min(visibleCards.length - 1, i + 1));
              }}
              disabled={safeIndex >= visibleCards.length - 1}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">All due cards reviewed!</p>
          <p className="text-xs text-slate-500 mt-1">
            Switch back to All cards to keep practicing or add new cards.
          </p>
          <button
            type="button"
            onClick={() => setFilterDue(false)}
            className="mt-4 px-4 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg cursor-pointer"
          >
            Show All Cards
          </button>
        </div>
      )}
    </div>
  );
}
