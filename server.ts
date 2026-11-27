import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// In-memory cache for Gutenberg full texts & Open Library searches
const gutenbergCache = new Map<number, { title: string; author: string; chapters: { title: string; content: string }[]; fullLength: number }>();
const openLibraryCache = new Map<string, { timestamp: number; data: unknown }>();

const ALLOWED_GUTENBERG_HOSTS = new Set([
  'www.gutenberg.org',
  'gutenberg.org',
  'aleph.gutenberg.org',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'bookverse-api' });
});

// 1. Gemini AI Mood-Based Book Concierge
app.post('/api/concierge', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      message?: unknown;
      history?: Array<{ role: string; text: string }>;
      catalogSample?: Array<{ id: string; title: string; author: string; genre: string; moods: string[]; isPublicDomain: boolean; quote: string }>;
    };

    if (typeof body.message !== 'string' || body.message.trim().length === 0 || body.message.length > 1000) {
      res.status(400).json({ error: 'Please provide a concise mood or reading prompt (1-1000 characters).' });
      return;
    }

    const ai = getGeminiClient();
    const catalogList = Array.isArray(body.catalogSample) ? body.catalogSample.slice(0, 80) : [];
    const catalogContext = catalogList
      .map((b) => `[id=${b.id}] "${b.title}" by ${b.author} (${b.genre}; moods: ${b.moods.join(', ')}; publicDomain=${b.isPublicDomain}) — "${b.quote}"`)
      .join('\n');

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'Reader' : 'Concierge'}: ${String(h.text).slice(0, 400)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are the BOOK VERSE Literary Concierge — a warm, deeply well-read, editorial book curator.
When a reader shares their mood, reading slump, aesthetic craving, or life moment, recommend 2 to 4 books strictly from the provided BOOK VERSE catalog list below.
Use the exact "id", "title", and "author" from the catalog list.
Keep your reply evocative, insightful, and concise (2-4 sentences).
For each book, choose suggestedAction:
- "read_free" if publicDomain=true
- "rent" if it's a fast-paced page-turner or short experiment
- "buy" if it's an enduring keeper
- "wishlist" if it's an atmospheric future read

BOOK VERSE CATALOG SUBSET:
${catalogContext}`;

    const prompt = historyText
      ? `Recent conversation:\n${historyText}\n\nReader's latest message: ${body.message.trim()}`
      : `Reader's message: ${body.message.trim()}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Warm literary concierge response tailored to the reader mood.',
            },
            moodSummary: {
              type: Type.STRING,
              description: 'Short 2-4 word editorial mood label (e.g. "Rainy Gothic Introspection").',
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  author: { type: Type.STRING },
                  reason: { type: Type.STRING, description: '1-sentence reason why this book fits their mood.' },
                  suggestedAction: {
                    type: Type.STRING,
                    description: 'One of: buy, rent, read_free, wishlist',
                  },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'The literary concierge returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini Concierge.';
    res.status(500).json({ error: message });
  }
});

// 2. Open Library Search Proxy
app.get('/api/openlibrary/search', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, Math.min(20, Number(req.query.page) || 1));
    if (!q || q.length > 120) {
      res.status(400).json({ error: 'Invalid search query.' });
      return;
    }

    const cacheKey = `${q.toLowerCase()}::${page}`;
    const cached = openLibraryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 15) {
      res.json(cached.data);
      return;
    }

    const url = new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q', q);
    url.searchParams.set('page', String(page));
    url.searchParams.set('limit', '24');
    url.searchParams.set('fields', 'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,first_sentence');

    const upstream = await fetch(url.toString(), {
      headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: `Open Library returned status ${upstream.status}` });
      return;
    }

    const raw = (await upstream.json()) as {
      numFound?: number;
      docs?: Array<{
        key?: string;
        title?: string;
        author_name?: string[];
        first_publish_year?: number;
        number_of_pages_median?: number;
        cover_i?: number;
        subject?: string[];
        first_sentence?: string[];
      }>;
    };

    const books = (raw.docs ?? []).map((doc, idx) => {
      const cleanId = (doc.key ?? `ol-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const author = doc.author_name?.[0] || 'Unknown Author';
      const coverId = doc.cover_i;
      const genre = doc.subject?.[0]?.slice(0, 32) || 'Fiction';
      const firstLine = Array.isArray(doc.first_sentence) ? doc.first_sentence[0] : undefined;
      return {
        id: `ol_${cleanId}`,
        title: doc.title || 'Untitled Volume',
        author,
        genre: mapOpenLibraryGenre(doc.subject ?? [genre]),
        year: doc.first_publish_year || 1995,
        pages: doc.number_of_pages_median || 288,
        coverId,
        coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
        quote: firstLine || `"Every book is a quiet room waiting for a curious mind." — ${author}`,
        summary: `Edition sourced live via Open Library (${doc.subject?.slice(0, 3).join(', ') || 'General Literature'}).`,
        price: 18.5,
        stock: 14,
        salesCount: 42,
        isPublicDomain: false,
        moods: ['Curious', 'Reflective'],
      };
    });

    const payload = { numFound: raw.numFound ?? books.length, books };
    openLibraryCache.set(cacheKey, { timestamp: Date.now(), data: payload });
    res.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Open Library search failed.';
    res.status(500).json({ error: message });
  }
});

function mapOpenLibraryGenre(subjects: string[]): string {
  const joined = subjects.join(' ').toLowerCase();
  if (joined.includes('science fiction') || joined.includes('fantasy') || joined.includes('magic')) return 'Sci-Fi & Fantasy';
  if (joined.includes('mystery') || joined.includes('detective') || joined.includes('thriller') || joined.includes('crime')) return 'Mystery & Thriller';
  if (joined.includes('romance') || joined.includes('love')) return 'Romance';
  if (joined.includes('psychology') || joined.includes('self-help') || joined.includes('habit')) return 'Self-Help & Psychology';
  if (joined.includes('business') || joined.includes('finance') || joined.includes('economics')) return 'Business & Finance';
  if (joined.includes('philosophy') || joined.includes('ethics') || joined.includes('stoic')) return 'Philosophy';
  if (joined.includes('manga') || joined.includes('graphic') || joined.includes('comic')) return 'Manga & Graphic Novels';
  if (joined.includes('history') || joined.includes('biography') || joined.includes('war')) return 'History';
  if (joined.includes('classic')) return 'Classics';
  return 'Fiction';
}

// 3. Gutendex Search Proxy
app.get('/api/gutenberg/books', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const url = new URL('https://gutendex.com/books');
    if (search) url.searchParams.set('search', search);

    const upstream = await fetch(url.toString(), {
      headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: `Gutendex returned status ${upstream.status}` });
      return;
    }

    const data = (await upstream.json()) as {
      results?: Array<{
        id: number;
        title: string;
        authors?: Array<{ name: string }>;
        subjects?: string[];
        formats?: Record<string, string>;
        download_count?: number;
      }>;
    };

    const books = (data.results ?? []).slice(0, 20).map((g) => ({
      gutenbergId: g.id,
      title: g.title,
      author: g.authors?.[0]?.name || 'Classic Author',
      coverUrl: g.formats?.['image/jpeg'] || '',
      downloads: g.download_count || 0,
      subjects: (g.subjects ?? []).slice(0, 3),
    }));

    res.json({ books });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to query Gutendex.';
    res.status(500).json({ error: message });
  }
});

// 4. Full-Text Project Gutenberg Book Fetcher & Chapter Parser
app.get('/api/gutenberg/text/:id', async (req: Request, res: Response) => {
  try {
    const gutenbergId = Number(req.params.id);
    if (!Number.isInteger(gutenbergId) || gutenbergId <= 0 || gutenbergId > 200000) {
      res.status(400).json({ error: 'Invalid Project Gutenberg book ID.' });
      return;
    }

    const cached = gutenbergCache.get(gutenbergId);
    if (cached) {
      res.json(cached);
      return;
    }

    const metaRes = await fetch(`https://gutendex.com/books/${gutenbergId}`, {
      headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!metaRes.ok) {
      res.status(502).json({ error: `Unable to fetch book metadata (${metaRes.status}).` });
      return;
    }

    const meta = (await metaRes.json()) as {
      title?: string;
      authors?: Array<{ name: string }>;
      formats?: Record<string, string>;
    };

    const formats = meta.formats ?? {};
    const candidateUrl =
      formats['text/plain; charset=utf-8'] ||
      formats['text/plain; charset=us-ascii'] ||
      formats['text/plain'] ||
      `https://www.gutenberg.org/cache/epub/${gutenbergId}/pg${gutenbergId}.txt`;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(candidateUrl);
    } catch {
      res.status(502).json({ error: 'Invalid upstream text URL.' });
      return;
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      res.status(400).json({ error: 'Unsupported URL protocol.' });
      return;
    }
    if (!ALLOWED_GUTENBERG_HOSTS.has(parsedUrl.hostname)) {
      res.status(403).json({ error: 'Upstream host is not in the Gutenberg allowlist.' });
      return;
    }

    const textRes = await fetch(parsedUrl.toString().replace(/^http:/, 'https:'), {
      headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!textRes.ok) {
      res.status(502).json({ error: `Failed to download book text (${textRes.status}).` });
      return;
    }

    const rawText = await textRes.text();
    const cleaned = stripGutenbergBoilerplate(rawText);
    const chapters = splitIntoChapters(cleaned, meta.title || `Edition #${gutenbergId}`);

    const result = {
      title: meta.title || `Gutenberg #${gutenbergId}`,
      author: meta.authors?.[0]?.name || 'Classic Author',
      chapters,
      fullLength: cleaned.length,
    };

    gutenbergCache.set(gutenbergId, result);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load full text from Project Gutenberg.';
    res.status(500).json({ error: message });
  }
});

function stripGutenbergBoilerplate(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const startMatch = normalized.match(/\*\*\* START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  const endMatch = normalized.match(/\*\*\* END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);

  let body = normalized;
  if (startMatch && startMatch.index !== undefined) {
    body = body.slice(startMatch.index + startMatch[0].length);
  }
  if (endMatch && endMatch.index !== undefined) {
    body = body.slice(0, endMatch.index);
  }
  return body.trim();
}

function splitIntoChapters(text: string, fallbackTitle: string): Array<{ title: string; content: string }> {
  // Split at standard Chapter / Book / Letter / Act headings
  const chapterRegex = /\n\s*((?:CHAPTER|Chapter|BOOK|Book|PART|Part|LETTER|Letter|ACT|Act|STAVE|Stave)\s+(?:[IVXLCDM\d]+|[A-Z][a-z]+)(?:[^\n]{0,60}))\s*\n/g;
  const matches = [...text.matchAll(chapterRegex)];

  if (matches.length >= 2) {
    const chapters: Array<{ title: string; content: string }> = [];
    const intro = text.slice(0, matches[0].index).trim();
    if (intro.length > 220) {
      chapters.push({ title: 'Prologue & Front Matter', content: intro });
    }
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const start = (m.index ?? 0) + m[0].length;
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
      const content = text.slice(start, end).trim();
      if (content.length > 60) {
        chapters.push({
          title: m[1].trim().replace(/\s+/g, ' '),
          content,
        });
      }
    }
    if (chapters.length > 0) return chapters.slice(0, 90);
  }

  // Fallback: chunk long texts cleanly into ~12,000-char sections
  const sections: Array<{ title: string; content: string }> = [];
  const chunkSize = 11000;
  let offset = 0;
  let index = 1;
  while (offset < text.length && sections.length < 60) {
    let cut = Math.min(text.length, offset + chunkSize);
    if (cut < text.length) {
      const nextBreak = text.indexOf('\n\n', cut);
      if (nextBreak !== -1 && nextBreak - cut < 1500) cut = nextBreak;
    }
    const content = text.slice(offset, cut).trim();
    if (content) {
      sections.push({
        title: sections.length === 0 ? `${fallbackTitle} — Part I` : `Section ${index}`,
        content,
      });
      index += 1;
    }
    offset = cut;
  }
  return sections.length > 0 ? sections : [{ title: fallbackTitle, content: text }];
}

// 5. Combined Live Search (Open Library + Google Books) for Personal Library Import
app.get('/api/books/import-search', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 140) {
      res.status(400).json({ error: 'Please enter a Title, Author, or ISBN (1-140 characters).' });
      return;
    }

    const cacheKey = `import::${q.toLowerCase()}`;
    const cached = openLibraryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 10) {
      res.json(cached.data);
      return;
    }

    const olUrl = new URL('https://openlibrary.org/search.json');
    olUrl.searchParams.set('q', q);
    olUrl.searchParams.set('limit', '12');
    olUrl.searchParams.set(
      'fields',
      'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn,subject,first_sentence',
    );

    const gbUrl = new URL('https://www.googleapis.com/books/v1/volumes');
    gbUrl.searchParams.set('q', q);
    gbUrl.searchParams.set('maxResults', '12');

    const [olRes, gbRes] = await Promise.allSettled([
      fetch(olUrl.toString(), {
        headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
        signal: AbortSignal.timeout(8000),
      }),
      fetch(gbUrl.toString(), {
        headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    type ImportBookResult = {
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
    };

    const merged: ImportBookResult[] = [];
    const seenKeys = new Set<string>();

    if (gbRes.status === 'fulfilled' && gbRes.value.ok) {
      const gbJson = (await gbRes.value.json()) as {
        items?: Array<{
          id?: string;
          volumeInfo?: {
            title?: string;
            authors?: string[];
            publishedDate?: string;
            pageCount?: number;
            categories?: string[];
            description?: string;
            imageLinks?: { thumbnail?: string; smallThumbnail?: string };
            industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
          };
        }>;
      };
      for (const item of gbJson.items ?? []) {
        const info = item.volumeInfo;
        if (!info?.title) continue;
        const author = info.authors?.[0] || 'Unknown Author';
        const dedup = `${info.title.toLowerCase()}::${author.toLowerCase()}`;
        if (seenKeys.has(dedup)) continue;
        seenKeys.add(dedup);

        const rawThumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';
        const coverUrl = rawThumb.replace(/^http:\/\//, 'https://').replace('&edge=curl', '');
        const yearMatch = info.publishedDate?.match(/\d{4}/);
        const isbn =
          info.industryIdentifiers?.find((x) => x.type?.includes('ISBN_13'))?.identifier ||
          info.industryIdentifiers?.[0]?.identifier ||
          '';

        merged.push({
          id: `gb_${(item.id || info.title).replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 64),
          title: info.title.slice(0, 200),
          author: author.slice(0, 140),
          year: yearMatch ? Number(yearMatch[0]) : 2000,
          pages: Math.max(40, Math.min(4000, info.pageCount || 280)),
          isbn: isbn.slice(0, 32),
          genre: mapOpenLibraryGenre(info.categories ?? ['Fiction']),
          coverUrl,
          quote: info.description
            ? `${info.description.slice(0, 140).trim()}…`
            : `Personal library volume by ${author}.`,
          source: 'googlebooks',
        });
      }
    }

    if (olRes.status === 'fulfilled' && olRes.value.ok) {
      const olJson = (await olRes.value.json()) as {
        docs?: Array<{
          key?: string;
          title?: string;
          author_name?: string[];
          first_publish_year?: number;
          number_of_pages_median?: number;
          cover_i?: number;
          isbn?: string[];
          subject?: string[];
          first_sentence?: string[];
        }>;
      };
      for (let i = 0; i < (olJson.docs ?? []).length; i += 1) {
        const doc = olJson.docs![i];
        if (!doc.title) continue;
        const author = doc.author_name?.[0] || 'Unknown Author';
        const dedup = `${doc.title.toLowerCase()}::${author.toLowerCase()}`;
        if (seenKeys.has(dedup)) continue;
        seenKeys.add(dedup);

        const firstLine = Array.isArray(doc.first_sentence) ? doc.first_sentence[0] : undefined;
        merged.push({
          id: `ol_${(doc.key || `idx_${i}`).replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 64),
          title: doc.title.slice(0, 200),
          author: author.slice(0, 140),
          year: doc.first_publish_year || 1998,
          pages: Math.max(40, Math.min(4000, doc.number_of_pages_median || 280)),
          isbn: (doc.isbn?.[0] || '').slice(0, 32),
          genre: mapOpenLibraryGenre(doc.subject ?? ['Fiction']),
          coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : '',
          quote: firstLine || `Cataloged in Open Library by ${author}.`,
          source: 'openlibrary',
        });
      }
    }

    const payload = { books: merged.slice(0, 24) };
    openLibraryCache.set(cacheKey, { timestamp: Date.now(), data: payload });
    res.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Book search failed.';
    res.status(500).json({ error: message });
  }
});

// 6. Safe Cover Proxy for Three.js WebGL & PNG Canvas CORS textures
const ALLOWED_COVER_HOSTS = new Set([
  'covers.openlibrary.org',
  'books.google.com',
  'books.googleusercontent.com',
]);

app.get('/api/cover-proxy', async (req: Request, res: Response) => {
  try {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const olid = typeof req.query.olid === 'string' ? req.query.olid.trim() : '';
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    let targetUrl = '';

    if (/^\d{1,12}$/.test(id)) {
      targetUrl = `https://covers.openlibrary.org/b/id/${id}-M.jpg`;
    } else if (/^OL\d{1,12}[MW]$/.test(olid)) {
      targetUrl = `https://covers.openlibrary.org/b/olid/${olid}-M.jpg`;
    } else if (rawUrl) {
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: 'Invalid cover URL.' });
        return;
      }
      if (parsed.protocol !== 'https:' || !ALLOWED_COVER_HOSTS.has(parsed.hostname)) {
        res.status(403).json({ error: 'Cover host not in allowlist.' });
        return;
      }
      targetUrl = parsed.toString();
    } else {
      res.status(400).json({ error: 'Valid numeric id, OLID, or allowlisted url is required.' });
      return;
    }

    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': 'BOOK-VERSE-Literary-App/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!upstream.ok) {
      res.status(404).end();
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buf);
  } catch {
    res.status(404).end();
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BOOK VERSE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
