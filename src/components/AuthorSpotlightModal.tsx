import React from 'react';
import { ArrowLeft, BookOpen, Heart, ShoppingBag } from 'lucide-react';
import type { BookRecord } from '../types/wtmp';
import { getAuthorSpotlight } from '../data/authors';
import { BookCover } from './BookCover';

interface AuthorSpotlightViewProps {
  authorName: string;
  books: BookRecord[];
  onBack: () => void;
  onSelectBook: (book: BookRecord) => void;
  onQuickReadFree: (book: BookRecord) => void;
  onQuickBuy: (book: BookRecord) => void;
  onToggleWishlist: (book: BookRecord) => void;
  wishlistedIds: Set<string>;
}

export const AuthorSpotlightView: React.FC<AuthorSpotlightViewProps> = ({
  authorName,
  books,
  onBack,
  onSelectBook,
  onQuickReadFree,
  onQuickBuy,
  onToggleWishlist,
  wishlistedIds,
}) => {
  const genres = Array.from(new Set(books.map((b) => b.genre)));
  const profile = getAuthorSpotlight(authorName, books.length, genres, books[0]?.quote);
  const initials = authorName
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b border-transparent hover:border-[var(--text-primary)] pb-0.5 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </button>

      {/* Cinema-Style Author Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-[#1E1B18] text-[#FAF6EE] border border-[var(--border-subtle)] mb-10">
        <img
          src="/src/assets/images/spotlight_author_atelier_1795746298399.jpg"
          alt={`${authorName} literary atelier`}
          className="absolute inset-0 w-full h-full object-cover opacity-38"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(20,18,16,0.96) 0%, rgba(20,18,16,0.82) 55%, rgba(20,18,16,0.55) 100%)',
          }}
        />

        <div className="relative z-10 p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-8 items-center">
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl bg-[#141210] border border-[#C59B27]/60 flex flex-col items-center justify-center shrink-0 shadow-xl">
            <span className="font-serif text-4xl sm:text-5xl font-semibold text-[#C59B27]">
              {initials}
            </span>
            <span className="text-[10px] uppercase tracking-widest text-[#FAF6EE]/60 mt-1">
              {profile.nationality}
            </span>
          </div>

          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#C59B27] mb-2">
              <span>Author Spotlight</span>
              <span aria-hidden="true">·</span>
              <span>{profile.era}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.genres.join(' / ')}</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-[#FAF6EE] mb-4">
              {profile.name}
            </h1>

            <p className="text-sm sm:text-base text-[#FAF6EE]/85 leading-relaxed mb-6">
              {profile.bio}
            </p>

            <blockquote className="font-serif italic text-base sm:text-lg text-[#E6C87A] border-t border-white/15 pt-4">
              “{profile.signatureQuote}”
            </blockquote>
          </div>
        </div>
      </div>

      {/* Works in BOOK VERSE */}
      <div className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-3 mb-6">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            Works in BOOK VERSE ({books.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Available for physical ownership, flexible 7/14/30-day rental, or instant 3D reading
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {books.map((book) => {
          const isWishlisted = wishlistedIds.has(book.id);
          return (
            <article
              key={book.id}
              className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md overflow-hidden flex flex-col justify-between group hover:-translate-y-0.5 transition-transform duration-200"
            >
              <div>
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="w-full aspect-[3/4] overflow-hidden block text-left"
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    genre={book.genre}
                    year={book.year}
                    coverUrl={book.coverUrl}
                    spineColor={book.spineColor}
                    accentColor={book.accentColor}
                    className="w-full h-full"
                  />
                </button>
                <div className="p-4">
                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mb-1.5">
                    <span>{book.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {book.year < 0 ? `${Math.abs(book.year)} BCE` : book.year}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{book.pages} pp.</span>
                  </div>
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)] leading-snug mb-2">
                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="text-left hover:text-[var(--accent-primary)] transition-colors"
                    >
                      {book.title}
                    </button>
                  </h3>
                  <p className="font-serif italic text-xs text-[var(--text-muted)] line-clamp-2 mb-3">
                    “{book.quote}”
                  </p>
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                  ${book.price.toFixed(2)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(book)}
                    aria-label="Wishlist edition"
                    className={`p-2 rounded-lg border transition-colors ${
                      isWishlisted
                        ? 'border-[var(--accent-secondary)] text-[var(--accent-secondary)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--text-primary)]'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" fill={isWishlisted ? 'currentColor' : 'none'} />
                  </button>
                  {book.isPublicDomain ? (
                    <button
                      type="button"
                      onClick={() => onQuickReadFree(book)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 flex items-center gap-1 whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Read Free
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onQuickBuy(book)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent-secondary)] text-white text-xs font-medium hover:opacity-90 flex items-center gap-1 whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Acquire
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
