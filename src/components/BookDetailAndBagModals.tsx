import React, { useState } from 'react';
import {
  BookOpen,
  Clock,
  Heart,
  Loader2,
  MapPin,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { BookRecord, CartItem } from '../types/wtmp';
import { BookCover } from './BookCover';
import { GENRE_CATEGORIES } from '../data/catalog';

interface BookDetailModalProps {
  book: BookRecord | null;
  wishlisted: boolean;
  onClose: () => void;
  onAuthorClick: (author: string) => void;
  onAddToCart: (book: BookRecord, mode: CartItem['mode'], price: number) => void;
  onReadFree: (book: BookRecord) => void;
  onToggleWishlist: (book: BookRecord) => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  wishlisted,
  onClose,
  onAuthorClick,
  onAddToCart,
  onReadFree,
  onToggleWishlist,
}) => {
  const [rentalTerm, setRentalTerm] = useState<'rent7' | 'rent14' | 'rent30'>('rent14');

  if (!book) return null;

  const rentalPrice =
    rentalTerm === 'rent7'
      ? book.rentPrice7
      : rentalTerm === 'rent14'
        ? book.rentPrice14
        : book.rentPrice30;

  return (
    <div className="fixed inset-0 z-50 bg-[#050507]/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="rounded-2xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--border-subtle)] max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 overflow-hidden shadow-2xl my-auto">
        <div className="md:col-span-5 bg-[#121215] p-6 sm:p-8 flex flex-col justify-between">
          <div className="aspect-[3/4] max-w-[260px] mx-auto w-full shadow-2xl border border-white/10">
            <BookCover
              title={book.title}
              author={book.author}
              genre={String(book.genre)}
              year={book.year}
              coverUrl={book.coverUrl}
              spineColor={book.spineColor}
              accentColor={book.accentColor}
              className="w-full h-full"
            />
          </div>
          <blockquote className="mt-6 border-t border-white/15 pt-4 font-serif italic text-xs sm:text-sm text-[#FAF6EE]/85 leading-relaxed">
            “{book.quote}”
          </blockquote>
        </div>

        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-[var(--bg-card-solid)]">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--accent-primary)] font-medium">
                <span>{book.genre}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {book.year < 0 ? `${Math.abs(book.year)} BCE` : book.year}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{book.pages} pages</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{book.stock} in stock</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close book details"
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] mt-3">
              {book.title}
            </h2>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAuthorClick(book.author);
              }}
              className="text-sm font-medium text-[var(--accent-secondary)] hover:underline mt-1"
            >
              By {book.author} → Open Author Spotlight
            </button>

            <p className="text-sm text-[var(--text-muted)] leading-relaxed mt-5">
              {book.summary}
            </p>

            {/* Rental Term Selector */}
            <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-2">
                Flexible Rental Duration (Convertible to Ownership Anytime)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'rent7' as const, label: '7 Days', price: book.rentPrice7 },
                  { key: 'rent14' as const, label: '14 Days', price: book.rentPrice14 },
                  { key: 'rent30' as const, label: '30 Days', price: book.rentPrice30 },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRentalTerm(opt.key)}
                    className={`py-2 px-3 rounded-lg border text-xs transition-colors ${
                      rentalTerm === opt.key
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-secondary)]'
                    }`}
                  >
                    <span className="block font-medium">{opt.label}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-85">
                      ${opt.price.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onAddToCart(book, 'buy', book.price);
                  onClose();
                }}
                className="py-2.5 px-4 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                Buy Physical · ${book.price.toFixed(2)}
              </button>

              <button
                type="button"
                onClick={() => {
                  onAddToCart(book, rentalTerm, rentalPrice);
                  onClose();
                }}
                className="py-2.5 px-4 rounded-lg bg-[var(--accent-secondary)] text-white text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-2"
              >
                <Clock className="w-4 h-4" />
                Rent ({rentalTerm.replace('rent', '')}d) · ${rentalPrice.toFixed(2)}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {book.isPublicDomain ? (
                <button
                  type="button"
                  onClick={() => {
                    onReadFree(book);
                    onClose();
                  }}
                  className="py-2.5 px-4 rounded-lg border border-[var(--accent-primary)] text-[var(--accent-primary)] text-xs font-semibold hover:bg-[var(--accent-primary)] hover:text-[var(--accent-ink)] flex items-center justify-center gap-2 transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  Read Free Public Domain E-Book
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(book, 'ebook_premium', Number((book.price * 0.65).toFixed(2)));
                    onClose();
                  }}
                  className="py-2.5 px-4 rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--bg-surface)] flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
                  Add Premium E-Book · ${(book.price * 0.65).toFixed(2)}
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleWishlist(book)}
                className={`py-2.5 px-4 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  wishlisted
                    ? 'border-[var(--accent-secondary)] bg-[var(--bg-surface)] text-[var(--accent-secondary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
                {wishlisted ? 'Saved as Translucent 3D Edition' : 'Wishlist on 3D Shelf'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CartBagDrawerProps {
  open: boolean;
  items: CartItem[];
  defaultAddress: string;
  isSignedIn: boolean;
  onClose: () => void;
  onRemoveItem: (index: number) => void;
  onCheckout: (shippingAddress: string) => Promise<void>;
  onRequireSignIn: () => void;
}

export const CartBagDrawer: React.FC<CartBagDrawerProps> = ({
  open,
  items,
  defaultAddress,
  isSignedIn,
  onClose,
  onRemoveItem,
  onCheckout,
  onRequireSignIn,
}) => {
  const [address, setAddress] = useState(defaultAddress || '221B Baker Street, London');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce((sum, i) => sum + i.price, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (items.length === 0 || address.trim().length < 3 || submitting) return;
    setSubmitting(true);
    try {
      await onCheckout(address.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#050507]/60">
      <div className="w-full max-w-md bg-[var(--bg-primary)] text-[var(--text-primary)] h-full flex flex-col border-l border-[var(--border-subtle)] shadow-2xl">
        <div className="px-6 py-4 bg-[var(--bg-card-solid)] border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
              BOOK VERSE Checkout Bag
            </p>
            <h2 className="font-serif text-xl font-semibold">
              Purchases & Rentals ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {items.length === 0 ? (
            <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-8 text-center">
              <ShoppingBag className="w-6 h-6 text-[var(--accent-primary)] mx-auto mb-2" />
              <p className="text-sm text-[var(--text-muted)]">
                Your reading bag is empty. Select Buy, Rent, or Premium E-Book on any volume.
              </p>
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={`${item.book.id}-${item.mode}-${idx}`}
                className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <h4 className="font-serif text-sm font-semibold truncate">{item.book.title}</h4>
                  <p className="text-xs text-[var(--text-muted)] truncate">{item.book.author}</p>
                  <p className="text-[11px] text-[var(--accent-primary)] font-medium mt-0.5">
                    {item.mode === 'buy'
                      ? 'Physical Purchase'
                      : item.mode === 'ebook_premium'
                        ? 'Premium E-Book'
                        : `${item.mode.replace('rent', '')}-Day Rental`}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-xs font-semibold">
                    ${item.price.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    aria-label="Remove item"
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 bg-[var(--bg-card-solid)] border-t border-[var(--border-subtle)] space-y-4">
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1.5">
              <MapPin className="w-3 h-3 inline mr-1" />
              Dispatch Destination Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              minLength={3}
              maxLength={280}
              placeholder="Street, City, Country…"
              className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Total</span>
            <span className="font-mono tabular-nums">${subtotal.toFixed(2)}</span>
          </div>

          <button
            type="submit"
            disabled={items.length === 0 || submitting}
            className="w-full py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-45 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSignedIn ? 'Place Order & Add to 3D Shelf' : 'Sign In to Checkout'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface MissingBookRequestModalProps {
  open: boolean;
  isSignedIn: boolean;
  onClose: () => void;
  onSubmit: (payload: { title: string; author: string; genre: string; reason: string }) => Promise<void>;
  onRequireSignIn: () => void;
}

export const MissingBookRequestModal: React.FC<MissingBookRequestModalProps> = ({
  open,
  isSignedIn,
  onClose,
  onSubmit,
  onRequireSignIn,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState<string>(GENRE_CATEGORIES[0]);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!title.trim() || !author.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        author: author.trim(),
        genre,
        reason: reason.trim(),
      });
      setTitle('');
      setAuthor('');
      setReason('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050507]/70 flex items-center justify-center p-4">
      <div className="rounded-2xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--border-subtle)] max-w-md w-full p-6 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
              Reader Acquisitions Desk
            </p>
            <h2 className="font-serif text-2xl font-semibold">
              Request a Missing Book
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Book Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. The Tartar Steppe"
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Author</label>
            <input
              type="text"
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="e.g. Dino Buzzati"
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Genre</label>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
            >
              {GENRE_CATEGORIES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Why should BOOK VERSE stock this edition?</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Edition notes or reading club request…"
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] font-semibold hover:opacity-90 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSignedIn ? 'Submit to Admin Queue' : 'Sign In to Submit Request'}
          </button>
        </form>
      </div>
    </div>
  );
};
