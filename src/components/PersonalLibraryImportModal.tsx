import React, { useMemo, useState } from 'react';
import {
  BookCheck,
  Check,
  CheckSquare,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { CATALOG_BOOKS } from '../data/catalog';
import type { BookRecord, ShelfStatus } from '../types/wtmp';
import { BookCover } from './BookCover';

export interface ImportedLibraryBookInput {
  bookId: string;
  title: string;
  author: string;
  genre: string;
  pages: number;
  coverUrl: string;
  quote: string;
  status: Extract<ShelfStatus, 'owned_physical' | 'completed' | 'currently_reading'>;
  rating: number;
  personalQuote: string;
  source: string;
  isbn: string;
}

interface SearchApiResult {
  id: string;
  title: string;
  author: string;
  year: number;
  pages: number;
  isbn: string;
  genre: string;
  coverUrl: string;
  quote: string;
  source: 'openlibrary' | 'googlebooks';
}

interface PersonalLibraryImportModalProps {
  open: boolean;
  isSignedIn: boolean;
  existingBookIds: Set<string>;
  onClose: () => void;
  onImportBooks: (entries: ImportedLibraryBookInput[]) => Promise<void>;
  onRequireSignIn: () => void;
}

const BULK_CHECKLIST_BOOKS: BookRecord[] = (() => {
  const picks: BookRecord[] = [];
  const seen = new Set<string>();
  const preferredTitles = [
    'Atomic Habits',
    'Dune',
    'Project Hail Mary',
    'The Great Gatsby',
    'Pride and Prejudice',
    '1984',
    'The Hobbit',
    'Sapiens',
    'Meditations',
    'The Alchemist',
    'Crime and Punishment',
    'The Psychology of Money',
    'Deep Work',
    'Thinking, Fast and Slow',
    'The Way of Kings',
    'The Silent Patient',
    'Gone Girl',
    'The Three-Body Problem',
    'Frankenstein',
    'Dracula',
    'Jane Eyre',
    'Brave New World',
    'The Odyssey',
    'Siddhartha',
    'The Midnight Library',
    'Tomorrow, and Tomorrow, and Tomorrow',
    'Circe',
    'The Song of Achilles',
    'The Art of War',
    'Moby-Dick',
    'The Picture of Dorian Gray',
    'Little Women',
    'The Secret History',
    'Educated',
    'Zero to One',
    'The Name of the Wind',
  ];

  for (const title of preferredTitles) {
    const match = CATALOG_BOOKS.find(
      (b) => b.title.toLowerCase() === title.toLowerCase(),
    );
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      picks.push(match);
    }
  }
  for (const b of CATALOG_BOOKS) {
    if (picks.length >= 36) break;
    if (!seen.has(b.id)) {
      seen.add(b.id);
      picks.push(b);
    }
  }
  return picks;
})();

export const PersonalLibraryImportModal: React.FC<PersonalLibraryImportModalProps> = ({
  open,
  isSignedIn,
  existingBookIds,
  onClose,
  onImportBooks,
  onRequireSignIn,
}) => {
  const [tab, setTab] = useState<'search' | 'bulk'>('search');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchApiResult[]>([]);

  // Single selected result logging state
  const [selectedResult, setSelectedResult] = useState<SearchApiResult | null>(null);
  const [status, setStatus] = useState<'owned_physical' | 'completed' | 'currently_reading'>('completed');
  const [rating, setRating] = useState<number>(5);
  const [personalQuote, setPersonalQuote] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  // Bulk checklist state
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<'owned_physical' | 'completed' | 'currently_reading'>('completed');
  const [savingBulk, setSavingBulk] = useState(false);
  const [bulkFilter, setBulkFilter] = useState('');

  const filteredBulk = useMemo(() => {
    const q = bulkFilter.trim().toLowerCase();
    if (!q) return BULK_CHECKLIST_BOOKS;
    return BULK_CHECKLIST_BOOKS.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        String(b.genre).toLowerCase().includes(q),
    );
  }, [bulkFilter]);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setSearchError(null);
    setSelectedResult(null);
    try {
      const res = await fetch(`/api/books/import-search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { books?: SearchApiResult[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Search failed.');
      }
      setResults(data.books ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search Open Library & Google Books.');
    } finally {
      setSearching(false);
    }
  };

  const handleSaveSingle = async () => {
    if (!selectedResult || savingSingle) return;
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSavingSingle(true);
    try {
      await onImportBooks([
        {
          bookId: selectedResult.id,
          title: selectedResult.title,
          author: selectedResult.author,
          genre: selectedResult.genre,
          pages: selectedResult.pages,
          coverUrl: selectedResult.coverUrl,
          quote: selectedResult.quote,
          status,
          rating,
          personalQuote: personalQuote.trim(),
          source: selectedResult.source,
          isbn: selectedResult.isbn,
        },
      ]);
      setSelectedResult(null);
      setPersonalQuote('');
      onClose();
    } finally {
      setSavingSingle(false);
    }
  };

  const toggleBulkId = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveBulk = async () => {
    if (checkedIds.size === 0 || savingBulk) return;
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSavingBulk(true);
    try {
      const selectedBooks = BULK_CHECKLIST_BOOKS.filter((b) => checkedIds.has(b.id));
      await onImportBooks(
        selectedBooks.map((b) => ({
          bookId: b.id,
          title: b.title,
          author: b.author,
          genre: String(b.genre),
          pages: b.pages,
          coverUrl: b.coverUrl,
          quote: b.quote,
          status: bulkStatus,
          rating: 5,
          personalQuote: '',
          source: 'bulk',
          isbn: '',
        })),
      );
      setCheckedIds(new Set());
      onClose();
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050507]/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="rounded-2xl bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-subtle)] max-w-4xl w-full shadow-2xl my-auto flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 bg-[var(--bg-card-solid)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
              Personal Library Import · Open Library & Google Books
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
              Add Books I Already Own / Have Read
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1">
              <button
                type="button"
                onClick={() => setTab('search')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'search' ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                }`}
              >
                Live API Search
              </button>
              <button
                type="button"
                onClick={() => setTab('bulk')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'bulk' ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                }`}
              >
                Quick Bulk-Add Checklist
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close library importer"
              className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'search' ? (
            <>
              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search any real book by Title, Author, or ISBN (e.g. 9780143127741, Project Hail Mary)…"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg text-sm bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="px-5 py-2.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-45 flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Search Books
                </button>
              </form>

              {searchError && (
                <p className="text-xs text-[var(--accent-secondary)] rounded-lg bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] px-4 py-2.5">
                  {searchError}
                </p>
              )}

              {selectedResult ? (
                <div className="rounded-xl bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-3">
                    <div className="aspect-[3/4] border border-[var(--border-subtle)] overflow-hidden rounded-lg">
                      <BookCover
                        title={selectedResult.title}
                        author={selectedResult.author}
                        genre={selectedResult.genre}
                        year={selectedResult.year}
                        coverUrl={selectedResult.coverUrl}
                        className="w-full h-full"
                        lazyResolve={false}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-9 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
                          {selectedResult.source === 'googlebooks' ? 'Google Books' : 'Open Library'} ·{' '}
                          <span className="font-mono tabular-nums">{selectedResult.pages} pages</span>
                          {selectedResult.isbn ? ` · ISBN ${selectedResult.isbn}` : ''}
                        </p>
                        <h3 className="font-serif text-xl font-semibold text-[var(--text-primary)] mt-1">
                          {selectedResult.title}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">{selectedResult.author}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedResult(null)}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                      >
                        Back to results
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1.5">
                        Reading & Shelf Tag
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          { id: 'owned_physical' as const, label: 'Owned on Physical Shelf' },
                          { id: 'completed' as const, label: 'Already Read (Completed)' },
                          { id: 'currently_reading' as const, label: 'Currently Reading' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setStatus(opt.id)}
                            className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                              status === opt.id
                                ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-ink)]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--accent-secondary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-6">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1.5">
                          Your Star Rating
                        </label>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((starVal) => (
                            <button
                              key={starVal}
                              type="button"
                              onClick={() => setRating(starVal)}
                              aria-label={`Rate ${starVal} stars`}
                              className="p-1 hover:scale-110 transition-transform"
                            >
                              <Star
                                className="w-5 h-5 text-[#F59E0B]"
                                fill={starVal <= rating ? '#F59E0B' : 'none'}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1">
                        Personal Favorite Quote (Optional)
                      </label>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={personalQuote}
                        onChange={(e) => setPersonalQuote(e.target.value)}
                        placeholder="Paste a line or reflection from this edition…"
                        className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingSingle}
                      onClick={handleSaveSingle}
                      className="px-5 py-2.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 flex items-center gap-2"
                    >
                      {savingSingle ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <BookCheck className="w-4 h-4" />
                      )}
                      {isSignedIn ? 'Save to 3D Shelf & Flex Card' : 'Sign In to Save'}
                    </button>
                  </div>
                </div>
              ) : results.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {results.map((book) => {
                    const alreadyOnShelf = existingBookIds.has(book.id);
                    return (
                      <div
                        key={book.id}
                        className="rounded-xl bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] p-3.5 flex gap-3 justify-between"
                      >
                        <div className="w-16 h-24 shrink-0 border border-[var(--border-subtle)] overflow-hidden rounded-md">
                          <BookCover
                            title={book.title}
                            author={book.author}
                            genre={book.genre}
                            year={book.year}
                            coverUrl={book.coverUrl}
                            className="w-full h-full"
                            lazyResolve={false}
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
                              {book.source === 'googlebooks' ? 'Google Books' : 'Open Library'} ·{' '}
                              <span className="font-mono tabular-nums">{book.pages}p</span>
                            </p>
                            <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)] line-clamp-2 mt-0.5">
                              {book.title}
                            </h4>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">{book.author}</p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResult(book);
                              setPersonalQuote('');
                            }}
                            className="mt-2 w-full py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-medium hover:opacity-90 flex items-center justify-center gap-1"
                          >
                            {alreadyOnShelf ? (
                              <>
                                <Check className="w-3 h-3" />
                                Update Shelf Log
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                Log This Book
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] p-8 text-center">
                  <Sparkles className="w-6 h-6 text-[var(--accent-secondary)] mx-auto mb-2" />
                  <p className="font-serif text-lg font-semibold mb-1">
                    Search Millions of Real Books Worldwide
                  </p>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                    Look up any Title, Author, or ISBN via Open Library & Google Books to log physical shelves and past reads, or switch to the Quick Bulk-Add Checklist to check off dozens of classics in seconds.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={bulkFilter}
                    onChange={(e) => setBulkFilter(e.target.value)}
                    placeholder="Filter checklist…"
                    className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none"
                  />
                  <select
                    value={bulkStatus}
                    onChange={(e) =>
                      setBulkStatus(
                        e.target.value as 'owned_physical' | 'completed' | 'currently_reading',
                      )
                    }
                    className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  >
                    <option value="completed">Tag as: Already Read (Completed)</option>
                    <option value="owned_physical">Tag as: Owned on Physical Shelf</option>
                    <option value="currently_reading">Tag as: Currently Reading</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedIds(new Set(filteredBulk.map((b) => b.id)))
                    }
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent-primary)]"
                  >
                    Select Visible ({filteredBulk.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckedIds(new Set())}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent-primary)]"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                {filteredBulk.map((book) => {
                  const checked = checkedIds.has(book.id);
                  const alreadyInVault = existingBookIds.has(book.id);
                  return (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => toggleBulkId(book.id)}
                      className={`text-left p-3 rounded-xl border flex items-start gap-3 transition-colors ${
                        checked
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'bg-[var(--bg-card-solid)] border-[var(--border-subtle)] hover:border-[var(--accent-secondary)]'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 mt-0.5 rounded-sm border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-white border-white text-black'
                            : 'border-[var(--border-subtle)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-sm font-semibold truncate">{book.title}</p>
                        <p
                          className={`text-[11px] truncate ${
                            checked ? 'opacity-85' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {book.author} · <span className="font-mono tabular-nums">{book.pages}p</span>
                          {alreadyInVault ? ' · In Vault' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  {checkedIds.size} books selected (
                  {BULK_CHECKLIST_BOOKS.filter((b) => checkedIds.has(b.id))
                    .reduce((s, b) => s + b.pages, 0)
                    .toLocaleString()}{' '}
                  pages)
                </p>
                <button
                  type="button"
                  disabled={checkedIds.size === 0 || savingBulk}
                  onClick={handleSaveBulk}
                  className="px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-45 flex items-center gap-2"
                >
                  {savingBulk ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckSquare className="w-4 h-4" />
                  )}
                  {isSignedIn
                    ? `Add Selected (${checkedIds.size}) to 3D Shelf & Flex Card`
                    : 'Sign In to Save Selected'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
