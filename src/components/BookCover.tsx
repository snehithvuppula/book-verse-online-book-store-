import React, { useEffect, useState } from 'react';

const resolvedCoverCache = new Map<string, string | null>();
const inflightRequests = new Map<string, Promise<string | null>>();

async function resolveOpenLibraryCover(title: string, author: string): Promise<string | null> {
  const key = `${title}::${author}`.toLowerCase();
  if (resolvedCoverCache.has(key)) {
    return resolvedCoverCache.get(key) ?? null;
  }
  if (inflightRequests.has(key)) {
    return inflightRequests.get(key)!;
  }

  const req = (async () => {
    try {
      const res = await fetch(
        `/api/openlibrary/search?q=${encodeURIComponent(`${title} ${author}`)}&page=1`,
      );
      if (!res.ok) {
        resolvedCoverCache.set(key, null);
        return null;
      }
      const data = (await res.json()) as { books?: Array<{ coverUrl?: string }> };
      const url = data.books?.find((b) => b.coverUrl)?.coverUrl ?? null;
      resolvedCoverCache.set(key, url);
      return url;
    } catch {
      resolvedCoverCache.set(key, null);
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, req);
  return req;
}

interface BookCoverProps {
  title: string;
  author: string;
  genre: string;
  year?: number;
  coverUrl?: string;
  spineColor?: string;
  accentColor?: string;
  className?: string;
  lazyResolve?: boolean;
}

export const BookCover: React.FC<BookCoverProps> = ({
  title,
  author,
  genre,
  year,
  coverUrl,
  spineColor = '#263B32',
  accentColor = '#C59B27',
  className = '',
  lazyResolve = true,
}) => {
  const [activeUrl, setActiveUrl] = useState<string>(coverUrl || '');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setActiveUrl(coverUrl || '');
    setFailed(false);
  }, [coverUrl]);

  useEffect(() => {
    if (coverUrl || !lazyResolve) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      resolveOpenLibraryCover(title, author).then((url) => {
        if (!cancelled && url) {
          setActiveUrl(url);
          setFailed(false);
        }
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [title, author, coverUrl, lazyResolve]);

  const showImage = Boolean(activeUrl) && !failed;

  return (
    <div
      className={`relative overflow-hidden select-none bg-[#1E1B18] ${className}`}
      style={{ backgroundColor: spineColor }}
    >
      {showImage ? (
        <img
          src={activeUrl}
          alt={`Cover of ${title} by ${author}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={(e) => {
            // Open Library returns a 1x1 GIF/JPG if no cover exists for an ID
            if (e.currentTarget.naturalWidth < 36 || e.currentTarget.naturalHeight < 36) {
              setFailed(true);
            }
          }}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      ) : (
        <div
          className="w-full h-full flex flex-col justify-between p-4 relative"
          style={{
            background: `linear-gradient(155deg, ${spineColor} 0%, #141210 100%)`,
          }}
        >
          {/* Left clothbound spine crease */}
          <div
            className="absolute inset-y-0 left-0 w-3 opacity-45"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.45) 55%, rgba(255,255,255,0.08) 100%)',
            }}
          />
          {/* Inner typographic gold rule */}
          <div
            className="relative z-10 h-full border px-3 py-4 flex flex-col justify-between"
            style={{ borderColor: `${accentColor}55` }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[10px] tracking-widest uppercase truncate"
                style={{ color: accentColor }}
              >
                {genre}
              </span>
              {year !== undefined && (
                <span className="text-[10px] font-mono tabular-nums opacity-70 text-[#FAF6EE]">
                  {year < 0 ? `${Math.abs(year)} BCE` : year}
                </span>
              )}
            </div>

            <div className="my-auto py-2">
              <h4 className="font-serif text-base sm:text-lg font-semibold leading-snug text-[#FAF6EE] line-clamp-4">
                {title}
              </h4>
            </div>

            <div className="pt-2 border-t" style={{ borderColor: `${accentColor}33` }}>
              <p className="text-xs font-medium tracking-wide text-[#FAF6EE]/85 truncate">
                {author}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
