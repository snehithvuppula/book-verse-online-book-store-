import type { BookRecord, GenreCategory } from '../types/wtmp';
import {
  CORE_PUBLIC_DOMAIN_CLASSICS,
  CURATED_MODERN_BOOKS,
  EXTENDED_CATALOG_SEEDS,
  type BookSeedTuple,
} from './catalogSeeds';

export const GENRE_CATEGORIES: GenreCategory[] = [
  'Fiction',
  'Sci-Fi & Fantasy',
  'Mystery & Thriller',
  'Romance',
  'Self-Help & Psychology',
  'Business & Finance',
  'Philosophy',
  'Manga & Graphic Novels',
  'History',
  'Classics',
];

const EXTRA_SEEDS: Array<[string, string, GenreCategory, number, number, string]> = [
  ['The Shadow of the Torturer: Folio', 'Gene Wolfe', 'Sci-Fi & Fantasy', 1980, 312, 'Baroque & Arcane'],
  ['The Book of Disquiet: Annotated', 'Fernando Pessoa', 'Classics', 1982, 544, 'Nocturnal & Reflective'],
  ['The Master of Ballantrae', 'Robert Louis Stevenson', 'Classics', 1889, 288, 'Scottish & Gothic'],
  ['Kidnapped', 'Robert Louis Stevenson', 'Classics', 1886, 264, 'Highland Adventure'],
  ['The Man Who Was Thursday', 'G. K. Chesterton', 'Mystery & Thriller', 1908, 192, 'Metaphysical & Witty'],
  ['Father Brown: Complete Stories', 'G. K. Chesterton', 'Mystery & Thriller', 1911, 480, 'Paradox & Cozy'],
  ['The Thirty-Nine Steps', 'John Buchan', 'Mystery & Thriller', 1915, 160, 'Moorland Chase'],
  ['The Secret Agent', 'Joseph Conrad', 'Mystery & Thriller', 1907, 312, 'London Fog'],
  ['Lord Jim', 'Joseph Conrad', 'Classics', 1900, 416, 'Honor & Sea'],
  ['Nostromo', 'Joseph Conrad', 'Classics', 1904, 560, 'Silver & Empire'],
  ['Kim', 'Rudyard Kipling', 'Classics', 1901, 368, 'Grand Trunk Road'],
  ['The Jungle Book', 'Rudyard Kipling', 'Classics', 1894, 240, 'Forest & Law'],
  ['Just So Stories', 'Rudyard Kipling', 'Classics', 1902, 160, 'Playful Fables'],
  ['The Wind in the Willows: Illustrated', 'Kenneth Grahame', 'Fiction', 1908, 272, 'Pastoral & Warm'],
  ['Peter Pan', 'J. M. Barrie', 'Classics', 1911, 208, 'Neverland & Nostalgia'],
  ['The Wonderful Wizard of Oz', 'L. Frank Baum', 'Sci-Fi & Fantasy', 1900, 224, 'Emerald City'],
  ['A Princess of Mars', 'Edgar Rice Burroughs', 'Sci-Fi & Fantasy', 1917, 192, 'Pulp Adventure'],
  ['Flatland', 'Edwin A. Abbott', 'Sci-Fi & Fantasy', 1884, 128, 'Geometric Satire'],
  ['The King in Yellow', 'Robert W. Chambers', 'Mystery & Thriller', 1895, 224, 'Decadent & Weird'],
  ['At the Mountains of Madness', 'H. P. Lovecraft', 'Sci-Fi & Fantasy', 1936, 168, 'Antarctic Cosmic'],
  ['The Haunting of Hill House', 'Shirley Jackson', 'Mystery & Thriller', 1959, 246, 'Architectural Dread'],
  ['We Have Always Lived in the Castle', 'Shirley Jackson', 'Mystery & Thriller', 1962, 146, 'Eccentric & Unsettling'],
  ['The Lottery and Other Stories', 'Shirley Jackson', 'Fiction', 1949, 302, 'Suburban Uncanny'],
  ['I Am Legend', 'Richard Matheson', 'Sci-Fi & Fantasy', 1954, 160, 'Solitary Survival'],
  ['The Haunting of Bly Manor', 'Henry James', 'Classics', 1898, 176, 'Victorian Ghosts'],
  ['Carmilla', 'J. Sheridan Le Fanu', 'Classics', 1872, 128, 'Gothic Novella'],
  ['The Woman in Black', 'Susan Hill', 'Mystery & Thriller', 1983, 160, 'Misty Causeway'],
  ['The Little Stranger', 'Sarah Waters', 'Mystery & Thriller', 2009, 498, 'Postwar Manor'],
  ['Fingersmith', 'Sarah Waters', 'Mystery & Thriller', 2002, 548, 'Victorian Twist'],
  ['Tipping the Velvet', 'Sarah Waters', 'Romance', 1998, 472, 'Theatrical & Bold'],
  ['The Song of Songs', 'John Steinbeck', 'Romance', 1939, 192, 'Earthy & Tender'],
  ['Cannery Row', 'John Steinbeck', 'Fiction', 1945, 181, 'Monterey & Warm'],
  ['Tortilla Flat', 'John Steinbeck', 'Fiction', 1935, 207, 'Bohemian & Wry'],
  ['The Pearl', 'John Steinbeck', 'Classics', 1947, 96, 'Parable & Sea'],
  ['Travels with Charley', 'John Steinbeck', 'History', 1962, 214, 'American Road'],
  ['The Red Pony', 'John Steinbeck', 'Classics', 1937, 128, 'Ranch & Youth'],
  ['A Tree Grows in Brooklyn', 'Betty Smith', 'Classics', 1943, 496, 'Resilient & Tender'],
  ['Rebecca of Sunnybrook Farm', 'Kate Douglas Wiggin', 'Classics', 1903, 256, 'Bright & Classic'],
  ['The Blue Castle', 'L. M. Montgomery', 'Romance', 1926, 224, 'Muskoka & Freedom'],
  ['Daddy-Long-Legs', 'Jean Webster', 'Romance', 1912, 192, 'Epistolary & Bright'],
  ['The Enchanted April', 'Elizabeth von Arnim', 'Romance', 1922, 240, 'Italian Villa'],
  ['I Capture the Castle', 'Dodie Smith', 'Romance', 1948, 343, 'Witty & Eccentric'],
  ['Cold Comfort Farm', 'Stella Gibbons', 'Fiction', 1932, 233, 'Pastoral Satire'],
  ['Jeeves and the Feudal Spirit', 'P. G. Wodehouse', 'Fiction', 1954, 224, 'Farce & Wit'],
  ['Right Ho, Jeeves', 'P. G. Wodehouse', 'Classics', 1934, 256, 'Immaculate Comedy'],
  ['Three Men in a Boat', 'Jerome K. Jerome', 'Classics', 1889, 192, 'Thames & Humorous'],
  ['The Importance of Being Earnest', 'Oscar Wilde', 'Classics', 1895, 96, 'Sparkling Epigrams'],
  ['An Ideal Husband', 'Oscar Wilde', 'Classics', 1895, 112, 'Drawing-Room Satire'],
  ['Pygmalion', 'George Bernard Shaw', 'Classics', 1913, 128, 'Phonetics & Class'],
  ['The Cherry Orchard', 'Anton Chekhov', 'Classics', 1904, 112, 'Twilight & Estate'],
  ['Selected Stories of Anton Chekhov', 'Anton Chekhov', 'Classics', 1899, 448, 'Humane & Concise'],
  ['Ward No. 6', 'Anton Chekhov', 'Philosophy', 1892, 128, 'Moral Inquiry'],
  ['The Death of Ivan Ilyich', 'Leo Tolstoy', 'Philosophy', 1886, 112, 'Mortality & Truth'],
  ['The Kreutzer Sonata', 'Leo Tolstoy', 'Classics', 1889, 144, 'Confessional'],
  ['Hadji Murad', 'Leo Tolstoy', 'History', 1912, 160, 'Caucasus & Resolve'],
  ['A Hero of Our Time', 'Mikhail Lermontov', 'Classics', 1840, 208, 'Byronic & Sharp'],
  ['The Captain’s Daughter', 'Alexander Pushkin', 'History', 1836, 176, 'Pugachev Rebellion'],
  ['Oblomov', 'Ivan Goncharov', 'Classics', 1859, 560, 'Indolence & Satire'],
  ['The Overcoat', 'Nikolai Gogol', 'Classics', 1842, 96, 'Petersburg Winter'],
  ['One Day in the Life of Ivan Denisovich', 'Aleksandr Solzhenitsyn', 'History', 1962, 182, 'Endurance & Dignity'],
  ['The Gulag Archipelago (Abridged)', 'Aleksandr Solzhenitsyn', 'History', 1973, 472, 'Historical Witness'],
  ['The Periodic Table', 'Primo Levi', 'History', 1975, 233, 'Chemistry & Memory'],
  ['If This Is a Man', 'Primo Levi', 'History', 1947, 204, 'Lucid Witness'],
  ['Man’s Fate', 'André Malraux', 'History', 1933, 283, 'Shanghai 1927'],
  ['The Tartar Steppe', 'Dino Buzzati', 'Fiction', 1940, 214, 'Fortress & Waiting'],
  ['Invisible Cities: Annotated', 'Italo Calvino', 'Philosophy', 1972, 176, 'Memory & Desire'],
  ['The Name of the Rose: Reader’s Guide', 'Umberto Eco', 'Philosophy', 1983, 128, 'Postscript & Craft'],
  ['Thinking in Systems', 'Donella H. Meadows', 'Business & Finance', 2008, 240, 'Feedback Loops'],
  ['The Fifth Discipline', 'Peter M. Senge', 'Business & Finance', 1990, 445, 'Learning Organizations'],
  ['Good Strategy Bad Strategy', 'Richard Rumelt', 'Business & Finance', 2011, 322, 'Kernel of Strategy'],
  ['7 Powers', 'Hamilton Helmer', 'Business & Finance', 2016, 200, 'Competitive Moats'],
  ['The Cold Start Problem', 'Andrew Chen', 'Business & Finance', 2021, 352, 'Network Effects'],
  ['Working Backwards', 'Colin Bryar & Bill Carr', 'Business & Finance', 2021, 304, 'Operational Rigor'],
  ['No Rules Rules', 'Reed Hastings & Erin Meyer', 'Business & Finance', 2020, 320, 'Candor & Talent'],
  ['Creative Selection', 'Ken Kocienda', 'Business & Finance', 2018, 288, 'Demo-Driven Craft'],
];

const SPINE_PALETTES: Record<GenreCategory, Array<[string, string]>> = {
  'Fiction': [
    ['#2E4057', '#E5C370'],
    ['#4A3728', '#DFB86C'],
    ['#3A5A40', '#F1E8D6'],
    ['#5B2C38', '#E7D19A'],
  ],
  'Sci-Fi & Fantasy': [
    ['#1A2639', '#D4AF37'],
    ['#22333B', '#EAE0D5'],
    ['#2D1E2F', '#E3B23C'],
    ['#1C3144', '#C59B27'],
  ],
  'Mystery & Thriller': [
    ['#1E1B18', '#C59B27'],
    ['#3D1C22', '#F0E6D2'],
    ['#2B2D42', '#D9BF77'],
    ['#232931', '#E2C044'],
  ],
  'Romance': [
    ['#6B3A4B', '#F4E8D8'],
    ['#7C4D46', '#F3DFC1'],
    ['#3B5249', '#E9D3B0'],
    ['#5E4152', '#EFE0C9'],
  ],
  'Self-Help & Psychology': [
    ['#344E41', '#DAD7CD'],
    ['#3D405B', '#F2CC8F'],
    ['#4E4A3F', '#E6D3A3'],
    ['#2F3E46', '#CAD2C5'],
  ],
  'Business & Finance': [
    ['#1D2D44', '#C59B27'],
    ['#2B2B28', '#D4B46A'],
    ['#2F4858', '#E9DFCE'],
    ['#3C362A', '#E0B95B'],
  ],
  'Philosophy': [
    ['#2C2A29', '#C59B27'],
    ['#3A443C', '#E8DFCA'],
    ['#463F3A', '#DCC48E'],
    ['#1F2421', '#D6B86D'],
  ],
  'Manga & Graphic Novels': [
    ['#19191B', '#E09F3E'],
    ['#3B1F2B', '#F2E9E4'],
    ['#1F2A44', '#E5B85B'],
    ['#2E282A', '#D6A954'],
  ],
  'History': [
    ['#4A3423', '#DFC180'],
    ['#354239', '#EADBC0'],
    ['#542E2A', '#E6CA8B'],
    ['#2D323A', '#D3B26C'],
  ],
  'Classics': [
    ['#263B32', '#D4AF37'],
    ['#4A2525', '#EAD9B7'],
    ['#2A2520', '#C59B27'],
    ['#31394D', '#E5CFA0'],
  ],
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function makeBookId(title: string, author: string, idx: number): string {
  const slug = `${title}_${author}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `wtmp_${idx}_${slug}`;
}

function buildBookFromSeed(seed: BookSeedTuple, idx: number): BookRecord {
  const [title, author, genre, year, pages, coverId, gutenbergId, mood, iconicQuote] = seed;
  const h = hashString(`${title}-${author}-${idx}`);
  const paletteList = SPINE_PALETTES[genre] ?? SPINE_PALETTES['Fiction'];
  const [spineColor, accentColor] = paletteList[h % paletteList.length];

  const isPublicDomain = typeof gutenbergId === 'number';
  const basePrice = isPublicDomain
    ? 14 + (h % 8)
    : genre === 'Manga & Graphic Novels'
      ? 12.99 + (h % 6)
      : 16.5 + (h % 14);
  const price = Number(basePrice.toFixed(2));
  const rentPrice7 = Number((price * 0.24).toFixed(2));
  const rentPrice14 = Number((price * 0.36).toFixed(2));
  const rentPrice30 = Number((price * 0.48).toFixed(2));

  // Deterministic varied inventory & sales so Admin & Staff dashboards show rich insights
  const stock = h % 13 === 0 ? 2 + (h % 3) : 8 + (h % 34);
  const salesCount = 45 + (h % 480);

  const coverUrl = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '';
  const summary = isPublicDomain
    ? `Complete public-domain edition of "${title}" by ${author} (${year < 0 ? `${Math.abs(year)} BCE` : year}), formatted for instant full-text reading inside the BOOK VERSE 3D Flip-Book Reader and available in clothbound print.`
    : `Curated ${genre} edition of "${title}" by ${author} (${year < 0 ? `${Math.abs(year)} BCE` : year}, ${pages} pages). Available for physical purchase, 7/14/30-day flexible rental, or digital reading in your Obsidian Vault.`;

  return {
    id: makeBookId(title, author, idx),
    title,
    author,
    genre,
    year,
    pages,
    price,
    rentPrice7,
    rentPrice14,
    rentPrice30,
    stock,
    salesCount,
    quote: iconicQuote,
    summary,
    coverId,
    coverUrl,
    gutenbergId,
    isPublicDomain,
    hasPremiumEbook: !isPublicDomain,
    moods: [mood, genre === 'Classics' ? 'Timeless' : 'Atmospheric'],
    spineColor,
    accentColor,
  };
}

const ALL_EXTENDED_TUPLES: BookSeedTuple[] = [
  ...CORE_PUBLIC_DOMAIN_CLASSICS,
  ...CURATED_MODERN_BOOKS,
  ...EXTENDED_CATALOG_SEEDS.map(([title, author, genre, year, pages, mood]): BookSeedTuple => [
    title,
    author,
    genre,
    year,
    pages,
    undefined,
    undefined,
    mood,
    `"${title}" remains a landmark work in ${genre} by ${author}.`,
  ]),
  ...EXTRA_SEEDS.map(([title, author, genre, year, pages, mood]): BookSeedTuple => [
    title,
    author,
    genre,
    year,
    pages,
    undefined,
    undefined,
    mood,
    `An enduring ${genre.toLowerCase()} volume crafted by ${author}.`,
  ]),
];

export const CATALOG_BOOKS: BookRecord[] = ALL_EXTENDED_TUPLES.map((seed, idx) =>
  buildBookFromSeed(seed, idx + 1),
);

export const ALL_MOODS: string[] = Array.from(
  new Set(CATALOG_BOOKS.flatMap((b) => b.moods)),
).sort();

export function getBookById(id: string): BookRecord | undefined {
  return CATALOG_BOOKS.find((b) => b.id === id);
}
