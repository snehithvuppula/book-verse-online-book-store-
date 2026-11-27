import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Instagram,
  Loader2,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react';
import type { BookRecord, ShelfItemDoc, UserProfileDoc } from '../types/wtmp';
import { getReaderTier } from '../lib/readerLevel';
import { summarizeLibraryStats } from '../lib/readingAnalytics.js';
import { BookCover } from './BookCover';

interface ReaderFlexCardProps {
  profile: UserProfileDoc;
  shelfItems: ShelfItemDoc[];
  catalog: BookRecord[];
  onOpenImportLibrary: () => void;
  onSelectFavoriteBook: (book: {
    bookId: string;
    title: string;
    author: string;
    coverUrl: string;
    quote: string;
  }) => Promise<void>;
}

function resolveProxyUrlForCanvas(coverUrl?: string): string | null {
  if (!coverUrl) return null;
  const idMatch = coverUrl.match(/\/b\/id\/(\d+)-/);
  if (idMatch?.[1]) return `/api/cover-proxy?id=${idMatch[1]}`;
  if (
    coverUrl.startsWith('https://books.google.com') ||
    coverUrl.startsWith('https://books.googleusercontent.com') ||
    coverUrl.startsWith('https://covers.openlibrary.org')
  ) {
    return `/api/cover-proxy?url=${encodeURIComponent(coverUrl)}`;
  }
  return null;
}

function loadCorsSafeImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let curr = '';
  for (const w of words) {
    const test = curr ? `${curr} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth) {
      if (curr) lines.push(curr);
      curr = w;
      if (lines.length >= maxLines) break;
    } else {
      curr = test;
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr);
  return lines;
}

async function renderFlexCardToPngBlob(
  profile: UserProfileDoc,
  shelfCount: number,
): Promise<Blob | null> {
  const tier = getReaderTier(profile.xp);
  const totalPagesRead = (profile.pagesRead ?? 0) + profile.pagesTurned;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 740;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = '#1E1B18';
  ctx.fillRect(0, 0, 1200, 740);

  // Editorial gold border frame
  ctx.strokeStyle = 'rgba(197, 155, 39, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 1144, 684);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 42, 1116, 656);

  // Header kicker & Tier title
  ctx.fillStyle = '#C59B27';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`BOOK VERSE READER DOSSIER · TIER ${tier.badgeCode}`, 72, 92);

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 46px "Playfair Display", Georgia, serif';
  ctx.fillText(tier.title, 72, 148);

  ctx.fillStyle = 'rgba(250, 246, 238, 0.72)';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${profile.displayName} · ${profile.countryTag} · Favorite Genre: ${profile.favoriteGenre}`,
    72,
    186,
  );

  // XP Bar
  ctx.fillStyle = 'rgba(250, 246, 238, 0.85)';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`${profile.xp.toLocaleString()} XP`, 72, 238);
  ctx.fillStyle = '#C59B27';
  ctx.textAlign = 'right';
  ctx.fillText(`NEXT MILESTONE: ${tier.nextThreshold.toLocaleString()} XP`, 1128, 238);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(72, 254, 1056, 14);
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(72, 254, Math.max(12, Math.round((1056 * tier.progressPercent) / 100)), 14);

  // Metrics row
  const stats = [
    { label: 'TOTAL BOOKS', value: String(profile.booksOwnedCount) },
    { label: 'PAGES READ', value: totalPagesRead.toLocaleString() },
    { label: 'VAULT SHELF', value: `${shelfCount} / ${profile.readingCapacity}` },
  ];
  stats.forEach((s, i) => {
    const x = 72 + i * 356;
    ctx.fillStyle = 'rgba(250, 246, 238, 0.55)';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(s.label, x, 316);
    ctx.fillStyle = i === 2 ? '#C59B27' : '#FAF6EE';
    ctx.font = '700 34px "JetBrains Mono", monospace';
    ctx.fillText(s.value, x, 358);
  });

  // Crowned #1 Favorite Book Spotlight Panel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillRect(72, 396, 1056, 260);
  ctx.strokeStyle = 'rgba(197, 155, 39, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(72, 396, 1056, 260);

  const favTitle = profile.favoriteBookTitle || 'Select Your #1 All-Time Favorite Book';
  const favAuthor = profile.favoriteBookAuthor || 'BOOK VERSE Personal Library';
  const favQuote =
    profile.favoriteBookQuote ||
    'Every volume on my obsidian shelf marks a journey across pages.';

  // Draw cover thumbnail
  const coverBox = { x: 100, y: 420, w: 145, h: 212 };
  const proxyUrl = resolveProxyUrlForCanvas(profile.favoriteBookCover);
  const coverImg = proxyUrl ? await loadCorsSafeImage(proxyUrl) : null;
  if (coverImg) {
    ctx.drawImage(coverImg, coverBox.x, coverBox.y, coverBox.w, coverBox.h);
  } else {
    ctx.fillStyle = '#263B32';
    ctx.fillRect(coverBox.x, coverBox.y, coverBox.w, coverBox.h);
    ctx.strokeStyle = '#C59B27';
    ctx.strokeRect(coverBox.x + 8, coverBox.y + 8, coverBox.w - 16, coverBox.h - 16);
    ctx.fillStyle = '#FAF6EE';
    ctx.font = '600 16px "Playfair Display", Georgia, serif';
    const miniLines = wrapCanvasText(ctx, favTitle, 110, 4);
    miniLines.forEach((ln, idx) => {
      ctx.fillText(ln, coverBox.x + 16, coverBox.y + 70 + idx * 24);
    });
  }

  ctx.fillStyle = '#C59B27';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CROWNED #1 ALL-TIME FAVORITE BOOK', 278, 444);

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 30px "Playfair Display", Georgia, serif';
  const titleLines = wrapCanvasText(ctx, favTitle, 810, 2);
  titleLines.forEach((ln, idx) => {
    ctx.fillText(ln, 278, 488 + idx * 36);
  });

  ctx.fillStyle = 'rgba(250, 246, 238, 0.72)';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`by ${favAuthor}`, 278, 488 + titleLines.length * 36 + 8);

  ctx.fillStyle = 'rgba(250, 246, 238, 0.86)';
  ctx.font = 'italic 20px "Playfair Display", Georgia, serif';
  const quoteLines = wrapCanvasText(ctx, `“${favQuote}”`, 810, 2);
  quoteLines.forEach((ln, idx) => {
    ctx.fillText(ln, 278, 594 + idx * 28);
  });

  ctx.fillStyle = 'rgba(250, 246, 238, 0.45)';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BOOK VERSE · CURATED LITERARY ECOSYSTEM', 72, 686);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export const ReaderFlexCard: React.FC<ReaderFlexCardProps> = ({
  profile,
  shelfItems,
  catalog,
  onOpenImportLibrary,
  onSelectFavoriteBook,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [sharingNative, setSharingNative] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [savingFavId, setSavingFavId] = useState<string | null>(null);

  const tier = getReaderTier(profile.xp);
  const libraryStats = useMemo(() => summarizeLibraryStats(shelfItems), [shelfItems]);
  const totalPagesRead = (profile.pagesRead ?? 0) + profile.pagesTurned;
  const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://bookverse.app';

  const shareCaption = useMemo(() => {
    const favPart = profile.favoriteBookTitle
      ? ` | #1 Favorite: "${profile.favoriteBookTitle}" by ${profile.favoriteBookAuthor}`
      : '';
    const hrsPart =
      libraryStats.estimatedHoursRead > 0
        ? ` · ~${libraryStats.estimatedHoursRead}h Reading Time`
        : '';
    return `My BOOK VERSE Reader Card — Tier ${tier.badgeCode}: ${tier.title} (${profile.xp.toLocaleString()} XP · ${profile.booksOwnedCount} Books · ${totalPagesRead.toLocaleString()} Pages Read${hrsPart})${favPart}`;
  }, [profile, tier, totalPagesRead, libraryStats.estimatedHoursRead]);

  const pickerCandidates = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const libraryItems = shelfItems.map((s) => ({
      bookId: s.bookId,
      title: s.title,
      author: s.author,
      coverUrl: s.coverUrl,
      quote: s.personalQuote || s.quote,
      inLibrary: true,
    }));
    const seen = new Set(libraryItems.map((x) => x.bookId));
    const catalogExtras = catalog
      .filter((c) => !seen.has(c.id))
      .slice(0, q ? 40 : 12)
      .map((c) => ({
        bookId: c.id,
        title: c.title,
        author: c.author,
        coverUrl: c.coverUrl,
        quote: c.quote,
        inLibrary: false,
      }));
    const merged = [...libraryItems, ...catalogExtras];
    if (!q) return merged.slice(0, 18);
    return merged
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.author.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [pickerQuery, shelfItems, catalog]);

  const handleCopyShareLink = () => {
    const text = `${shareCaption}\n${shareUrl}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setShareNote('Share link & Flex Card summary copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2200);
    });
  };

  const handleDownloadPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    try {
      const blob = await renderFlexCardToPngBlob(profile, shelfItems.length);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bookverse-reader-card-${profile.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShareNote('Downloaded high-res Reader Flex Card PNG.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleInstagramStoryShare = async () => {
    await handleDownloadPng();
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    setShareNote('Card PNG saved & caption copied — ready to upload directly to Instagram Stories!');
  };

  const handleNativeShare = async () => {
    if (sharingNative) return;
    setSharingNative(true);
    try {
      const blob = await renderFlexCardToPngBlob(profile, shelfItems.length);
      if (blob && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File([blob], 'bookverse-reader-card.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `${profile.displayName}'s BOOK VERSE Reader Card`,
            text: shareCaption,
            files: [file],
          });
          setShareNote('Shared Flex Card image!');
          return;
        }
        await navigator.share({
          title: `${profile.displayName}'s BOOK VERSE Reader Card`,
          text: shareCaption,
          url: shareUrl,
        });
        setShareNote('Shared Flex Card!');
        return;
      }
      handleCopyShareLink();
    } catch {
      // User cancelled native share
    } finally {
      setSharingNative(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareCaption} ${shareUrl}`)}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareCaption)}&url=${encodeURIComponent(shareUrl)}`;
  const linkedinHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="rounded-2xl bg-[#16151A] text-[#FAF6EE] border border-[#C59B27]/45 p-6 sm:p-7 relative overflow-hidden shadow-lg">
      {/* Top Identity Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-[#C59B27] mb-1">
            BOOK VERSE Reader Dossier · Tier {tier.badgeCode}
          </p>
          <h3 className="font-serif text-2xl font-semibold text-[#FAF6EE]">
            {tier.title}
          </h3>
          <p className="text-xs text-[#FAF6EE]/70 mt-0.5">
            {profile.displayName} · {profile.countryTag} · Favorite: {profile.favoriteGenre}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenImportLibrary}
            className="px-3 py-2 bg-[#C59B27] text-[#1E1B18] text-xs font-semibold hover:bg-[#d7ad36] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Books I Already Own / Have Read
          </button>
          <div className="w-10 h-10 border border-[#C59B27]/60 bg-[#C59B27]/15 flex items-center justify-center">
            <Award className="w-5 h-5 text-[#C59B27]" />
          </div>
        </div>
      </div>

      {/* XP Progress Bar */}
      <div className="mb-5">
        <div className="flex items-center justify-between text-xs mb-1.5 font-mono tabular-nums">
          <span className="text-[#FAF6EE]/80">{profile.xp.toLocaleString()} XP Earned</span>
          <span className="text-[#C59B27]">Next Milestone: {tier.nextThreshold.toLocaleString()} XP</span>
        </div>
        <div className="h-2 w-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#C59B27] transition-all duration-500"
            style={{ width: `${tier.progressPercent}%` }}
          />
        </div>
      </div>

      {/* Core Metrics */}
      <div className="grid grid-cols-3 gap-4 py-4 border-t border-b border-white/10">
        <div>
          <p className="text-[11px] text-[#FAF6EE]/55">Total Books</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-[#FAF6EE]">
            {profile.booksOwnedCount}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#FAF6EE]/55">Pages Read</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-[#FAF6EE]">
            {totalPagesRead.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#FAF6EE]/55">Vault Capacity</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-[#C59B27]">
            {shelfItems.length} / {profile.readingCapacity}
          </p>
        </div>
      </div>

      {/* Crowned #1 All-Time Favorite Book Spotlight */}
      <div className="mt-5 p-4 bg-white/[0.04] border border-[#C59B27]/35">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] uppercase tracking-widest text-[#C59B27] font-semibold flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" />
            Crowned #1 All-Time Favorite Book
          </span>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="text-[11px] text-[#FAF6EE]/80 hover:text-[#C59B27] underline whitespace-nowrap"
          >
            {profile.favoriteBookTitle ? 'Change #1 Favorite' : 'Pick #1 Favorite'}
          </button>
        </div>

        {profile.favoriteBookTitle ? (
          <div className="flex items-start gap-4">
            <div className="w-14 h-20 shrink-0 border border-[#C59B27]/40 overflow-hidden">
              <BookCover
                title={profile.favoriteBookTitle}
                author={profile.favoriteBookAuthor || ''}
                genre="Favorite"
                coverUrl={profile.favoriteBookCover}
                className="w-full h-full"
                lazyResolve={false}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-serif text-base font-semibold text-[#FAF6EE] leading-snug">
                {profile.favoriteBookTitle}
              </h4>
              <p className="text-xs text-[#FAF6EE]/70 mt-0.5">
                by {profile.favoriteBookAuthor}
              </p>
              {profile.favoriteBookQuote && (
                <p className="font-serif italic text-xs text-[#FAF6EE]/85 mt-2 line-clamp-2">
                  “{profile.favoriteBookQuote}”
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#FAF6EE]/65">
              Crown your #1 all-time favorite book from your library to spotlight its cover and quote on your shareable Flex Card.
            </p>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="px-3 py-1.5 bg-[#C59B27] text-[#1E1B18] text-xs font-semibold shrink-0 whitespace-nowrap"
            >
              Crown Book
            </button>
          </div>
        )}
      </div>

      {/* Direct Social Media Sharing & PNG Download Bar */}
      <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingPng}
            onClick={handleDownloadPng}
            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-xs font-medium text-[#FAF6EE] flex items-center gap-1.5 whitespace-nowrap"
          >
            {exportingPng ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-[#C59B27]" />}
            PNG Card
          </button>

          <button
            type="button"
            disabled={sharingNative}
            onClick={handleNativeShare}
            className="px-3 py-1.5 bg-[#C59B27] text-[#1E1B18] hover:bg-[#d7ad36] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share Card
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 border border-white/15 hover:border-[#C59B27] text-xs text-[#FAF6EE]/85 flex items-center gap-1 whitespace-nowrap"
          >
            WhatsApp
            <ExternalLink className="w-3 h-3" />
          </a>

          <button
            type="button"
            onClick={handleInstagramStoryShare}
            className="px-2.5 py-1.5 border border-white/15 hover:border-[#C59B27] text-xs text-[#FAF6EE]/85 flex items-center gap-1 whitespace-nowrap"
          >
            <Instagram className="w-3 h-3" />
            IG Stories
          </button>

          <a
            href={twitterHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 border border-white/15 hover:border-[#C59B27] text-xs text-[#FAF6EE]/85 flex items-center gap-1 whitespace-nowrap"
          >
            X
            <ExternalLink className="w-3 h-3" />
          </a>

          <a
            href={linkedinHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 border border-white/15 hover:border-[#C59B27] text-xs text-[#FAF6EE]/85 flex items-center gap-1 whitespace-nowrap"
          >
            LinkedIn
            <ExternalLink className="w-3 h-3" />
          </a>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-2.5 py-1.5 border border-white/15 hover:border-[#C59B27] text-xs text-[#FAF6EE]/85 flex items-center gap-1 whitespace-nowrap"
          >
            {copied ? <Check className="w-3 h-3 text-[#C59B27]" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>

        {shareNote && (
          <p className="text-[11px] text-[#C59B27]">{shareNote}</p>
        )}
      </div>

      {/* Favorite Book Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-[#050507]/75 flex items-center justify-center p-4">
          <div className="rounded-2xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--border-subtle)] max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
                  Flex Card Spotlight
                </p>
                <h3 className="font-serif text-xl font-semibold">
                  Crown Your #1 All-Time Favorite Book
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search your library or BOOK VERSE catalog…"
                className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {pickerCandidates.map((cand) => (
                <div
                  key={cand.bookId}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-14 shrink-0 border border-[var(--border-subtle)] overflow-hidden rounded-sm">
                      <BookCover
                        title={cand.title}
                        author={cand.author}
                        genre="Favorite"
                        coverUrl={cand.coverUrl}
                        className="w-full h-full"
                        lazyResolve={false}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-semibold truncate">{cand.title}</p>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {cand.author} {cand.inLibrary ? '· In Your Library' : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={savingFavId === cand.bookId}
                    onClick={async () => {
                      setSavingFavId(cand.bookId);
                      try {
                        await onSelectFavoriteBook(cand);
                        setPickerOpen(false);
                      } finally {
                        setSavingFavId(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 shrink-0 flex items-center gap-1"
                  >
                    <Crown className="w-3 h-3" />
                    {savingFavId === cand.bookId ? 'Saving…' : 'Crown #1'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
