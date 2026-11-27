import React, { useState } from 'react';
import { BookOpen, Heart, Loader2, MessageSquare, Send, ShoppingBag, Sparkles, X } from 'lucide-react';
import type { BookRecord } from '../types/wtmp';
import { getBookById } from '../data/catalog';

interface ConciergeRec {
  id: string;
  title: string;
  author: string;
  reason: string;
  suggestedAction: 'buy' | 'rent' | 'read_free' | 'wishlist';
}

interface ConciergeMessage {
  role: 'user' | 'assistant';
  text: string;
  moodSummary?: string;
  recommendations?: ConciergeRec[];
}

interface MoodConciergeDrawerProps {
  catalog: BookRecord[];
  open: boolean;
  onClose: () => void;
  onBuyBook: (book: BookRecord) => void;
  onRentBook: (book: BookRecord) => void;
  onReadFreeBook: (book: BookRecord) => void;
  onAddWishlist: (book: BookRecord) => void;
}

const QUICK_MOODS = [
  'Rainy evening gothic mystery, slow and atmospheric',
  'In a reading slump — need something fast and unforgettable',
  'Calm Stoic philosophy or quiet reflection',
  'Sweeping sci-fi worldbuilding I can disappear into',
];

export const MoodConciergeDrawer: React.FC<MoodConciergeDrawerProps> = ({
  catalog,
  open,
  onClose,
  onBuyBook,
  onRentBook,
  onReadFreeBook,
  onAddWishlist,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConciergeMessage[]>([
    {
      role: 'assistant',
      text: 'Welcome to the BOOK VERSE AI Mood Concierge. Describe your current mood, weather, or reading slump—I will pair you with volumes from our 540+ title library.',
      moodSummary: 'Ready for Discovery',
    },
  ]);

  if (!open) return null;

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const updatedMessages: ConciergeMessage[] = [
      ...messages,
      { role: 'user', text: trimmed },
    ];
    setMessages(updatedMessages);
    setInput('');
    setLoading(true);

    try {
      const tokens = trimmed.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
      const scored = catalog
        .map((book) => {
          const hay = `${book.title} ${book.author} ${book.genre} ${book.moods.join(' ')} ${book.summary}`.toLowerCase();
          let score = book.isPublicDomain ? 1 : 0;
          tokens.forEach((tok) => {
            if (hay.includes(tok)) score += 3;
          });
          return { book, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 75)
        .map(({ book }) => ({
          id: book.id,
          title: book.title,
          author: book.author,
          genre: book.genre,
          moods: book.moods,
          isPublicDomain: book.isPublicDomain,
          quote: book.quote,
        }));

      const res = await fetch('/api/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: updatedMessages.map((m) => ({ role: m.role, text: m.text })),
          catalogSample: scored,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Concierge returned ${res.status}`);
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'Here are curated editions suited to your mood.',
          moodSummary: data.moodSummary,
          recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini Concierge.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[var(--bg-primary)] text-[var(--text-primary)] border-l border-[var(--border-subtle)] shadow-2xl flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 bg-[var(--bg-card-solid)] border-b border-[var(--border-subtle)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
          <div>
            <h3 className="font-serif text-lg font-semibold leading-tight">
              BOOK VERSE AI Mood Concierge
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Curated prescriptions across 540+ volumes
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Mood Concierge"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Mood Starters */}
      <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-wrap gap-1.5">
        {QUICK_MOODS.map((mood) => (
          <button
            key={mood}
            type="button"
            onClick={() => sendPrompt(mood)}
            className="text-[11px] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] text-left transition-colors"
          >
            {mood}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[92%] rounded-xl p-4 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              {msg.moodSummary && (
                <p className="text-[11px] uppercase tracking-wider text-[var(--accent-primary)] font-semibold mb-1.5">
                  {msg.moodSummary}
                </p>
              )}
              <p>{msg.text}</p>

              {msg.recommendations && msg.recommendations.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  {msg.recommendations.map((rec) => {
                    const matched =
                      getBookById(rec.id) ||
                      catalog.find(
                        (b) => b.title.toLowerCase() === rec.title.toLowerCase(),
                      );
                    if (!matched) return null;

                    return (
                      <div
                        key={matched.id}
                        className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div>
                            <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                              {matched.title}
                            </h4>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {matched.author} · {matched.genre}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-primary)]">
                            {matched.isPublicDomain ? 'FREE' : `$${matched.price.toFixed(2)}`}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mb-2.5">{rec.reason}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => onBuyBook(matched)}
                            className="px-2.5 py-1 rounded-md bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-medium hover:opacity-90 inline-flex items-center gap-1"
                          >
                            <ShoppingBag className="w-3 h-3" />
                            Buy
                          </button>
                          <button
                            type="button"
                            onClick={() => onRentBook(matched)}
                            className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--accent-secondary)]"
                          >
                            Rent
                          </button>
                          {matched.isPublicDomain && (
                            <button
                              type="button"
                              onClick={() => onReadFreeBook(matched)}
                              className="px-2.5 py-1 rounded-md bg-[var(--accent-secondary)] text-white text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <BookOpen className="w-3 h-3" />
                              Read Free E-Book
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onAddWishlist(matched)}
                            className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[var(--accent-primary)]"
                          >
                            <Heart className="w-3 h-3" />
                            3D Shelf
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] w-fit">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
            Curating editions for your mood…
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
            {error}
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="p-4 bg-[var(--bg-card-solid)] border-t border-[var(--border-subtle)] flex items-center gap-2"
      >
        <MessageSquare className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your mood, setting, or slump…"
          className="flex-1 text-sm bg-transparent focus:outline-none text-[var(--text-primary)]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium disabled:opacity-40 hover:opacity-90 flex items-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
};
