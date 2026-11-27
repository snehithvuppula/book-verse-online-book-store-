import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import type { BookRecord, OrderDoc, OrderStatus, ShelfItemDoc } from '../types/wtmp';
import { BookCover } from './BookCover';
import { getBookById } from '../data/catalog';

interface OrdersAndStashViewProps {
  orders: OrderDoc[];
  shelfItems: ShelfItemDoc[];
  onRepurchaseRental: (order: OrderDoc) => Promise<void>;
  onOpenReader: (item: ShelfItemDoc) => void;
  onClaimGutenbergBook: (gutenberg: {
    gutenbergId: number;
    title: string;
    author: string;
    coverUrl: string;
  }) => Promise<void>;
  onOpenVault3D: () => void;
}

const ORDER_STAGES: OrderStatus[] = ['Ordered', 'Packed', 'Dispatched', 'Delivered'];

function formatCountdown(expiresIso?: string): string {
  if (!expiresIso) return 'Active Rental';
  const diff = new Date(expiresIso).getTime() - Date.now();
  if (diff <= 0) return 'Rental term ended';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  return `${days}d ${hours}h remaining`;
}

export const OrdersAndStashView: React.FC<OrdersAndStashViewProps> = ({
  orders,
  shelfItems,
  onRepurchaseRental,
  onOpenReader,
  onClaimGutenbergBook,
  onOpenVault3D,
}) => {
  const [activeTab, setActiveTab] = useState<'stash' | 'orders'>('stash');
  const [gutendexQuery, setGutendexQuery] = useState('');
  const [gutendexLoading, setGutendexLoading] = useState(false);
  const [gutendexResults, setGutendexResults] = useState<
    Array<{ gutenbergId: number; title: string; author: string; coverUrl: string; downloads: number }>
  >([]);
  const [repurchasingId, setRepurchasingId] = useState<string | null>(null);

  const readableStash = useMemo(
    () => shelfItems.filter((i) => i.status !== 'wishlist'),
    [shelfItems],
  );

  const searchGutendex = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gutendexQuery.trim() || gutendexLoading) return;
    setGutendexLoading(true);
    try {
      const res = await fetch(
        `/api/gutenberg/books?search=${encodeURIComponent(gutendexQuery.trim())}`,
      );
      const data = await res.json();
      setGutendexResults(Array.isArray(data.books) ? data.books : []);
    } catch {
      setGutendexResults([]);
    } finally {
      setGutendexLoading(false);
    }
  };

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 mb-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold mb-1">
            Digital Vault & Fulfillment Ledger
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            E-Book Stash & My Orders
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('stash')}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'stash'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              E-Book Stash ({readableStash.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'orders'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Orders & Rentals ({orders.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenVault3D}
            className="px-4 py-2 rounded-xl bg-[var(--accent-secondary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            Enter 3D Bookshelf
          </button>
        </div>
      </div>

      {activeTab === 'stash' ? (
        <div className="space-y-10">
          {readableStash.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-10 text-center">
              <BookOpen className="w-7 h-7 text-[var(--accent-primary)] mx-auto mb-3" />
              <h2 className="font-serif text-xl font-semibold mb-2">
                Your E-Book Stash Is Empty
              </h2>
              <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
                Claim any free public-domain classic below via Project Gutenberg or purchase/rent books from the catalog to launch them in the 3D Flip-Book Reader.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {readableStash.map((item) => {
                const cat = getBookById(item.bookId);
                return (
                  <article
                    key={item.id}
                    className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md overflow-hidden flex flex-col justify-between group"
                  >
                    <div>
                      <div className="aspect-[3/4] overflow-hidden">
                        <BookCover
                          title={item.title}
                          author={item.author}
                          genre={item.genre}
                          coverUrl={item.coverUrl}
                          spineColor={cat?.spineColor}
                          accentColor={cat?.accentColor}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-4">
                        <div className="flex items-center gap-2 text-[11px] text-[var(--accent-primary)] font-medium mb-1">
                          <span>
                            {item.status === 'ebook_free'
                              ? 'Free Public Domain'
                              : item.status === 'rented'
                                ? 'Active Rental'
                                : item.isPreOwned
                                  ? 'Pre-Owned Library'
                                  : 'Owned Edition'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[var(--text-muted)]">
                            p. {item.currentPage}/{item.totalPages}
                          </span>
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)] leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">{item.author}</p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => onOpenReader(item)}
                        className="w-full py-2.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-2 transition-opacity"
                      >
                        <BookOpen className="w-4 h-4" />
                        Read Now (3D Flip-Book)
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Live Project Gutenberg / Gutendex Classic Claimer */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
                  Gutendex / Project Gutenberg Live Archive
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)] mt-1">
                  Claim Full-Text Public Domain Classics
                </h2>
              </div>

              <form onSubmit={searchGutendex} className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={gutendexQuery}
                    onChange={(e) => setGutendexQuery(e.target.value)}
                    placeholder="Search Austen, Verne, Doyle, Poe…"
                    className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={gutendexLoading}
                  className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 whitespace-nowrap"
                >
                  {gutendexLoading ? 'Searching…' : 'Search Archive'}
                </button>
              </form>
            </div>

            {gutendexLoading ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-6">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
                Querying Project Gutenberg catalog…
              </div>
            ) : gutendexResults.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {gutendexResults.map((g) => (
                  <div
                    key={g.gutenbergId}
                    className="rounded-xl border border-[var(--border-subtle)] p-4 bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-[11px] font-mono tabular-nums text-[var(--accent-primary)] mb-1">
                        Gutenberg #{g.gutenbergId}
                      </p>
                      <h4 className="font-serif text-sm font-semibold line-clamp-2">
                        {g.title}
                      </h4>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{g.author}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClaimGutenbergBook(g)}
                      className="w-full py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90"
                    >
                      Claim Full Text & Add
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Search any classic author or title above to import complete, unabridged public-domain texts directly into your E-Book Stash.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-10 text-center">
              <Package className="w-7 h-7 text-[var(--accent-primary)] mx-auto mb-3" />
              <h2 className="font-serif text-xl font-semibold mb-2">No Orders or Rentals Yet</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Acquire a physical edition or start a 7, 14, or 30-day rental from the storefront to track live warehouse fulfillment here.
              </p>
            </div>
          ) : (
            orders.map((order) => {
              const stageIdx = ORDER_STAGES.indexOf(order.status);
              const isActiveRental = order.orderType === 'rental' && !order.repurchased;
              const catalogMatch: BookRecord | undefined = getBookById(order.bookId);
              const buyoutDiff = catalogMatch
                ? Math.max(4, Number((catalogMatch.price - order.totalAmount).toFixed(2)))
                : 9.5;

              return (
                <div
                  key={order.id}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-24 shrink-0 border border-[var(--border-subtle)] overflow-hidden rounded-md">
                      <BookCover
                        title={order.bookTitle}
                        author={order.bookAuthor}
                        genre={order.orderType === 'rental' ? 'Rental' : 'Edition'}
                        coverUrl={order.coverUrl}
                        className="w-full h-full"
                        lazyResolve={false}
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] mb-1">
                        <span className="font-mono tabular-nums">#{order.id.slice(-8)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[var(--accent-primary)]">
                          {order.repurchased
                            ? 'Converted to Permanent Ownership'
                            : order.orderType === 'rental'
                              ? `${order.rentalDays}-Day Rental`
                              : 'Physical Purchase'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                          ${order.totalAmount.toFixed(2)}
                        </span>
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
                        {order.bookTitle}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Shipping to: {order.shippingAddress}
                      </p>

                      {isActiveRental && (
                        <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-[var(--accent-secondary)] font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          <span className="font-mono tabular-nums">
                            {formatCountdown(order.rentalExpiresAt)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    <div className="flex items-center gap-2">
                      {ORDER_STAGES.map((stage, i) => {
                        const completed = i <= stageIdx;
                        return (
                          <div key={stage} className="flex items-center gap-2">
                            <div className="flex flex-col items-center">
                              <div
                                className={`w-7 h-7 rounded-md flex items-center justify-center border text-xs ${
                                  completed
                                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-ink)]'
                                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                                }`}
                              >
                                {stage === 'Dispatched' ? (
                                  <Truck className="w-3.5 h-3.5" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <span
                                className={`text-[10px] mt-1 whitespace-nowrap ${
                                  completed ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {stage}
                              </span>
                            </div>
                            {i < ORDER_STAGES.length - 1 && (
                              <div
                                className={`w-6 h-px mb-4 ${
                                  i < stageIdx ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-subtle)]'
                                }`}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {isActiveRental && (
                      <button
                        type="button"
                        disabled={repurchasingId === order.id}
                        onClick={async () => {
                          setRepurchasingId(order.id);
                          try {
                            await onRepurchaseRental(order);
                          } finally {
                            setRepurchasingId(null);
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[var(--accent-secondary)] text-white text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {repurchasingId === order.id
                          ? 'Converting…'
                          : `Repurchase / Keep Forever (+$${buyoutDiff.toFixed(2)})`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
};
