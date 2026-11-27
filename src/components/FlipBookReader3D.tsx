import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  List,
  Loader2,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import type { ShelfItemDoc } from '../types/wtmp';
import { BookCover } from './BookCover';
import { getBookById } from '../data/catalog';

interface FlipBookReader3DProps {
  item: ShelfItemDoc;
  onClose: () => void;
  onProgressUpdate: (
    itemId: string,
    currentPage: number,
    pagesTurnedDelta: number,
    bookmarks: number[],
  ) => void;
}

interface ChapterData {
  title: string;
  content: string;
}

interface ReaderPage {
  pageNumber: number;
  chapterTitle: string;
  chapterIndex: number;
  text: string;
}

function buildFallbackChapters(item: ShelfItemDoc): ChapterData[] {
  const catalogBook = getBookById(item.bookId);
  const summary =
    catalogBook?.summary ||
    `Curated BOOK VERSE edition of ${item.title} by ${item.author}.`;
  const quote = item.quote || catalogBook?.quote || '';

  return [
    {
      title: 'Frontispiece & Epigraph',
      content: `${item.title}\nBy ${item.author}\n\n“${quote}”\n\n${summary}\n\nEvery volume inside the BOOK VERSE Obsidian Vault is preserved with tactile pagination, persistent marginal bookmarks, and real-time reading progression. Turn the page using the right corner, arrow keys, or horizontal swipe to explore the chapters below.`,
    },
    {
      title: 'Chapter I — The Opening Motif',
      content: `In ${item.title}, ${item.author} establishes the central atmosphere with deliberate pacing and precision. Notice how the opening cadence invites the reader to slow down and inhabit the physical geometry of the world.\n\nAcross ${item.totalPages} pages, recurring motifs of memory, consequence, and transformation gather momentum. Readers often pause at the margin here to mark the contrast between the protagonist's outward composure and the quieter tension humming beneath every conversation.\n\n${summary} Consider how the epigraph—“${quote}”—frames every decision that follows.`,
    },
    {
      title: 'Chapter II — Turning Point & Architecture',
      content: `As the middle chapters unfold, ${item.author} widens the lens from personal predicament to broader moral and historical stakes. Minor characters who appeared incidental in the opening pages return carrying decisive weight.\n\nIn the BOOK VERSE Reader, you can save bookmarks at any spread, jump cleanly between chapters using the table of contents, or adjust your typographic scale to match your evening reading light.\n\nEvery spread you turn inside this 3D reader contributes directly toward your Reader Level XP and total pages turned.`,
    },
    {
      title: 'Chapter III — Resonance & Afterword',
      content: `The closing movement of ${item.title} gathers its earlier threads without rushing toward easy consolation. What lingers after the final sentence is not merely plot resolution, but the altered attention with which you look back at the opening page.\n\nThank you for reading inside the BOOK VERSE Obsidian Vault. Tip: Public-domain classics marked "Free Public Domain E-Book" stream complete unabridged texts straight from Project Gutenberg.`,
    },
  ];
}

function paginateChapters(
  chapters: ChapterData[],
  charsPerPage: number,
): { pages: ReaderPage[]; chapterStartPages: Array<{ title: string; pageNumber: number }> } {
  const pages: ReaderPage[] = [];
  const chapterStartPages: Array<{ title: string; pageNumber: number }> = [];

  chapters.forEach((chapter, chapterIndex) => {
    const startPage = pages.length + 1;
    chapterStartPages.push({ title: chapter.title, pageNumber: startPage });

    const paragraphs = chapter.content.split(/\n+/).filter((p) => p.trim().length > 0);
    let buffer = '';

    const pushBuffer = () => {
      if (buffer.trim()) {
        pages.push({
          pageNumber: pages.length + 1,
          chapterTitle: chapter.title,
          chapterIndex,
          text: buffer.trim(),
        });
        buffer = '';
      }
    };

    for (const para of paragraphs) {
      if (para.length > charsPerPage) {
        // Split very long paragraph cleanly along word boundaries
        const words = para.split(/\s+/);
        for (const w of words) {
          if ((buffer + ' ' + w).length > charsPerPage) {
            pushBuffer();
          }
          buffer = buffer ? `${buffer} ${w}` : w;
        }
        buffer += '\n\n';
      } else {
        if ((buffer + '\n\n' + para).length > charsPerPage && buffer.trim().length > 0) {
          pushBuffer();
        }
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      }
    }
    pushBuffer();
  });

  if (pages.length === 0) {
    pages.push({
      pageNumber: 1,
      chapterTitle: 'Page 1',
      chapterIndex: 0,
      text: 'This volume is ready to read.',
    });
  }

  return { pages, chapterStartPages };
}

export const FlipBookReader3D: React.FC<FlipBookReader3DProps> = ({
  item,
  onClose,
  onProgressUpdate,
}) => {
  const [coverOpened, setCoverOpened] = useState(false);
  const [chapters, setChapters] = useState<ChapterData[]>([]);
  const [loadingText, setLoadingText] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [spreadIndex, setSpreadIndex] = useState(0); // 0 = pages 1-2, 1 = pages 3-4, etc.
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev' | null>(null);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [tocOpen, setTocOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<number[]>(item.bookmarks ?? []);
  const dragStartXRef = useRef<number | null>(null);
  const catalogMatch = getBookById(item.bookId);

  // Smooth opening hardcover animation on mount
  useEffect(() => {
    const timer = window.setTimeout(() => setCoverOpened(true), 240);
    return () => window.clearTimeout(timer);
  }, [item.id]);

  // Load real Project Gutenberg full text if available
  useEffect(() => {
    let cancelled = false;
    const gid = item.gutenbergId ?? catalogMatch?.gutenbergId;
    if (!gid) {
      setChapters(buildFallbackChapters(item));
      setTextError(null);
      return;
    }

    setLoadingText(true);
    setTextError(null);
    fetch(`/api/gutenberg/text/${gid}`)
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Gutenberg returned ${res.status}`);
        }
        return res.json();
      })
      .then((data: { chapters?: ChapterData[] }) => {
        if (cancelled) return;
        if (Array.isArray(data.chapters) && data.chapters.length > 0) {
          setChapters(data.chapters);
        } else {
          setChapters(buildFallbackChapters(item));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setTextError(err instanceof Error ? err.message : 'Unable to fetch full text.');
        setChapters(buildFallbackChapters(item));
      })
      .finally(() => {
        if (!cancelled) setLoadingText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item.id, item.gutenbergId, catalogMatch?.gutenbergId]);

  const charsPerPage = fontSize === 'sm' ? 1280 : fontSize === 'md' ? 980 : 760;

  const { pages, chapterStartPages } = useMemo(
    () => paginateChapters(chapters, charsPerPage),
    [chapters, charsPerPage],
  );

  const totalSpreads = Math.max(1, Math.ceil(pages.length / 2));

  // Restore saved page spread once pages load
  useEffect(() => {
    if (pages.length > 0 && item.currentPage > 1) {
      const targetSpread = Math.min(totalSpreads - 1, Math.floor((item.currentPage - 1) / 2));
      setSpreadIndex(targetSpread);
    }
  }, [pages.length]);

  const leftPage = pages[spreadIndex * 2];
  const rightPage = pages[spreadIndex * 2 + 1];

  const turnSpread = useCallback(
    (direction: 'next' | 'prev') => {
      if (!coverOpened) {
        setCoverOpened(true);
        return;
      }
      if (direction === 'next' && spreadIndex < totalSpreads - 1) {
        setFlipDirection('next');
        const nextIdx = spreadIndex + 1;
        window.setTimeout(() => {
          setSpreadIndex(nextIdx);
          setFlipDirection(null);
          const newPageNum = nextIdx * 2 + 1;
          onProgressUpdate(item.id, newPageNum, 2, bookmarks);
        }, 280);
      } else if (direction === 'prev' && spreadIndex > 0) {
        setFlipDirection('prev');
        const prevIdx = spreadIndex - 1;
        window.setTimeout(() => {
          setSpreadIndex(prevIdx);
          setFlipDirection(null);
          const newPageNum = prevIdx * 2 + 1;
          onProgressUpdate(item.id, newPageNum, 1, bookmarks);
        }, 280);
      }
    },
    [coverOpened, spreadIndex, totalSpreads, item.id, onProgressUpdate, bookmarks],
  );

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') turnSpread('next');
      if (e.key === 'ArrowLeft') turnSpread('prev');
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [turnSpread, onClose]);

  const toggleBookmark = () => {
    const pageNum = leftPage?.pageNumber ?? 1;
    const updated = bookmarks.includes(pageNum)
      ? bookmarks.filter((b) => b !== pageNum)
      : [...bookmarks, pageNum].sort((a, b) => a - b);
    setBookmarks(updated);
    onProgressUpdate(item.id, pageNum, 0, updated);
  };

  const jumpToPage = (pageNum: number) => {
    const targetSpread = Math.min(totalSpreads - 1, Math.max(0, Math.floor((pageNum - 1) / 2)));
    setSpreadIndex(targetSpread);
    setTocOpen(false);
    onProgressUpdate(item.id, pageNum, 0, bookmarks);
  };

  const isBookmarked = leftPage ? bookmarks.includes(leftPage.pageNumber) : false;
  const textSizeClass =
    fontSize === 'sm'
      ? 'text-[13px] leading-[1.65]'
      : fontSize === 'md'
        ? 'text-[15px] leading-[1.72]'
        : 'text-[17px] leading-[1.78]';

  return (
    <div className="fixed inset-0 z-50 bg-[#050507] text-[#FAF6EE] flex flex-col">
      {/* Warm overhead lamp vignette */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 50% 45%, rgba(197, 155, 39, 0.10) 0%, rgba(5, 5, 7, 0.96) 72%)',
        }}
      />

      {/* Top Reader Bar */}
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10 bg-[#0B0A0C]/90">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setTocOpen((o) => !o)}
            className="px-3 py-1.5 border border-white/15 text-xs text-[#FAF6EE]/85 hover:border-[#C59B27] hover:text-[#C59B27] flex items-center gap-1.5 whitespace-nowrap"
          >
            <List className="w-3.5 h-3.5" />
            Chapters ({chapterStartPages.length})
          </button>
          <div className="min-w-0">
            <h2 className="font-serif text-sm sm:text-base font-semibold truncate text-[#FAF6EE]">
              {item.title}
            </h2>
            <p className="text-[11px] text-[#FAF6EE]/60 truncate">
              {item.author} · {leftPage?.chapterTitle || 'Opening Cover'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Font-size toggle */}
          <div className="hidden sm:flex items-center border border-white/15 p-0.5">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={`px-2 py-1 text-[11px] font-mono uppercase ${
                  fontSize === sz ? 'bg-[#C59B27] text-[#1E1B18] font-semibold' : 'text-[#FAF6EE]/70'
                }`}
              >
                <span className="inline-flex items-center gap-0.5">
                  <TypeIcon className="w-3 h-3" />
                  {sz}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleBookmark}
            className={`px-3 py-1.5 border text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isBookmarked
                ? 'border-[#C59B27] bg-[#C59B27]/20 text-[#C59B27]'
                : 'border-white/15 text-[#FAF6EE]/80 hover:border-[#C59B27]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? '#C59B27' : 'none'} />
            {isBookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-xs text-[#FAF6EE] flex items-center gap-1 whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </header>

      {/* Chapter Jump Drawer */}
      {tocOpen && (
        <aside className="absolute top-[57px] left-0 bottom-0 w-80 max-w-[90vw] z-30 bg-[#100F10] border-r border-white/15 overflow-y-auto p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-base font-semibold text-[#C59B27]">
              Table of Contents
            </h3>
            <button
              type="button"
              onClick={() => setTocOpen(false)}
              className="text-[#FAF6EE]/60 hover:text-[#FAF6EE]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {bookmarks.length > 0 && (
            <div className="mb-5 pb-4 border-b border-white/10">
              <p className="text-[11px] uppercase tracking-wider text-[#C59B27] mb-2">
                Saved Bookmarks
              </p>
              <div className="flex flex-wrap gap-1.5">
                {bookmarks.map((bm) => (
                  <button
                    key={bm}
                    type="button"
                    onClick={() => jumpToPage(bm)}
                    className="px-2.5 py-1 bg-[#C59B27]/20 border border-[#C59B27]/40 text-xs font-mono tabular-nums text-[#FAF6EE] hover:bg-[#C59B27] hover:text-[#1E1B18]"
                  >
                    p. {bm}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            {chapterStartPages.map((ch, i) => (
              <button
                key={`${ch.title}-${i}`}
                type="button"
                onClick={() => jumpToPage(ch.pageNumber)}
                className="w-full text-left px-3 py-2 text-xs hover:bg-white/5 flex items-center justify-between gap-2 border-b border-white/5"
              >
                <span className="truncate text-[#FAF6EE]/85">{ch.title}</span>
                <span className="font-mono tabular-nums text-[#C59B27] shrink-0">
                  p. {ch.pageNumber}
                </span>
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* Main 3D Flip-Book Stage */}
      <main
        className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8 overflow-hidden book-stage"
        onPointerDown={(e) => {
          dragStartXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (dragStartXRef.current === null) return;
          const delta = e.clientX - dragStartXRef.current;
          dragStartXRef.current = null;
          if (delta < -60) turnSpread('next');
          if (delta > 60) turnSpread('prev');
        }}
      >
        {loadingText ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#C59B27]" />
            <p className="font-serif text-lg">Typesetting Full-Text Gutenberg Edition…</p>
            <p className="text-xs text-[#FAF6EE]/60">
              Streaming chapters and binding two-page parchment spreads
            </p>
          </div>
        ) : (
          <div className="relative w-full max-w-5xl h-[74vh] min-h-[460px] flex items-center justify-center">
            {/* Hardcover Book Container */}
            <div className="relative w-full h-full flex shadow-[0_35px_90px_rgba(0,0,0,0.85)]">
              {/* Left Page (or inside of opened front cover) */}
              <div
                onClick={() => turnSpread('prev')}
                title="Click or press Left Arrow to turn back"
                className={`relative w-1/2 h-full paper-texture text-[#1E1B18] border-r border-[#1E1B18]/15 p-6 sm:p-10 flex flex-col justify-between cursor-pointer select-text transition-transform duration-300 ${
                  flipDirection === 'prev' ? 'scale-[0.985] opacity-90' : ''
                }`}
                style={{
                  boxShadow: 'inset -24px 0 36px -18px rgba(30, 27, 24, 0.25)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] text-[#1E1B18]/55 border-b border-[#1E1B18]/10 pb-2 mb-4">
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="font-mono tabular-nums">
                    {leftPage ? `p. ${leftPage.pageNumber}` : ''}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto pr-2">
                  {leftPage ? (
                    <>
                      <p className="text-[11px] uppercase tracking-widest text-[#3A5A40] font-semibold mb-3">
                        {leftPage.chapterTitle}
                      </p>
                      <div className={`font-serif whitespace-pre-line text-[#1E1B18]/90 ${textSizeClass}`}>
                        {leftPage.text}
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-[#1E1B18]/50">
                      Endpaper
                    </div>
                  )}
                </div>

                <div className="pt-3 flex items-center justify-between text-[11px] text-[#1E1B18]/45">
                  <span className="inline-flex items-center gap-1">
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev Page
                  </span>
                  <span className="font-mono tabular-nums">{leftPage?.pageNumber ?? ''}</span>
                </div>
              </div>

              {/* Right Page */}
              <div
                onClick={() => turnSpread('next')}
                title="Click or press Right Arrow to turn forward"
                className={`relative w-1/2 h-full paper-texture text-[#1E1B18] p-6 sm:p-10 flex flex-col justify-between cursor-pointer select-text transition-transform duration-300 ${
                  flipDirection === 'next' ? 'scale-[0.985] opacity-90' : ''
                }`}
                style={{
                  boxShadow: 'inset 24px 0 36px -18px rgba(30, 27, 24, 0.25)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] text-[#1E1B18]/55 border-b border-[#1E1B18]/10 pb-2 mb-4">
                  <span className="truncate font-medium">{item.author}</span>
                  <span className="font-mono tabular-nums">
                    {rightPage ? `p. ${rightPage.pageNumber}` : 'Finis'}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto pr-2">
                  {rightPage ? (
                    <div className={`font-serif whitespace-pre-line text-[#1E1B18]/90 ${textSizeClass}`}>
                      {rightPage.text}
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6">
                      <p className="font-serif text-xl text-[#1E1B18] mb-2">Finis</p>
                      <p className="text-xs text-[#1E1B18]/60">
                        You have reached the final leaf of this edition.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-3 flex items-center justify-between text-[11px] text-[#1E1B18]/45">
                  <span className="font-mono tabular-nums">{rightPage?.pageNumber ?? ''}</span>
                  <span className="inline-flex items-center gap-1">
                    Next Page <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* Animated 3D Turning Page Leaf Overlay during page turn */}
              {flipDirection && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-1/2 paper-texture border border-[#1E1B18]/20 shadow-2xl origin-left z-30"
                  style={{
                    transform:
                      flipDirection === 'next'
                        ? 'rotateY(-155deg)'
                        : 'rotateY(-25deg)',
                    transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              )}

              {/* 3D Swinging Hardcover Front Cover (hinged at center spine, swings open smoothly) */}
              <div
                onClick={() => setCoverOpened(true)}
                className={`book-leaf absolute top-0 bottom-0 right-0 w-1/2 origin-left z-40 cursor-pointer ${
                  coverOpened ? 'pointer-events-none' : ''
                }`}
                style={{
                  transform: coverOpened ? 'rotateY(-178deg)' : 'rotateY(0deg)',
                  opacity: coverOpened ? 0 : 1,
                  transition: 'transform 0.95s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease 0.55s',
                }}
              >
                <div className="book-face absolute inset-0 shadow-2xl border-l-4 border-[#C59B27]/60">
                  <BookCover
                    title={item.title}
                    author={item.author}
                    genre={item.genre}
                    coverUrl={item.coverUrl}
                    spineColor={catalogMatch?.spineColor}
                    accentColor={catalogMatch?.accentColor}
                    className="w-full h-full"
                    lazyResolve={false}
                  />
                  {!coverOpened && (
                    <div className="absolute bottom-6 inset-x-6 bg-[#050507]/85 border border-[#C59B27]/50 py-2.5 text-center text-xs text-[#FAF6EE]">
                      Opening Hardcover Edition…
                    </div>
                  )}
                </div>
                <div className="book-face book-face-back absolute inset-0 bg-[#2A231D] border border-[#C59B27]/20" />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Reader Footer Bar */}
      <footer className="relative z-20 px-6 py-3 border-t border-white/10 bg-[#0B0A0C]/90 flex items-center justify-between gap-4 text-xs">
        <div className="text-[#FAF6EE]/65 hidden sm:block">
          {textError
            ? `Using offline curated text (${textError})`
            : item.gutenbergId || catalogMatch?.gutenbergId
              ? 'Full unabridged Project Gutenberg text'
              : 'Curated BOOK VERSE Reader Edition'}
        </div>

        <div className="flex items-center gap-3 mx-auto sm:mx-0">
          <button
            type="button"
            disabled={spreadIndex <= 0}
            onClick={() => turnSpread('prev')}
            className="px-3.5 py-1.5 border border-white/15 disabled:opacity-35 hover:border-[#C59B27] flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <span className="font-mono tabular-nums text-[#C59B27]">
            Page {leftPage?.pageNumber ?? 1}–{rightPage?.pageNumber ?? leftPage?.pageNumber ?? 1} of{' '}
            {pages.length}
          </span>

          <button
            type="button"
            disabled={spreadIndex >= totalSpreads - 1}
            onClick={() => turnSpread('next')}
            className="px-3.5 py-1.5 border border-white/15 disabled:opacity-35 hover:border-[#C59B27] flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
