/**
 * Pure JavaScript utility helpers for BOOK VERSE catalog filtering,
 * publication formatting, rental pricing, and reader display formatting.
 */

/**
 * Formats a publication year, converting negative years into BCE labels.
 * @param {number} year
 * @returns {string}
 */
export function formatPublicationYear(year) {
  const num = Number(year);
  if (!Number.isFinite(num)) return 'Classic';
  return num < 0 ? `${Math.abs(Math.round(num))} BCE` : String(Math.round(num));
}

/**
 * Calculates rental pricing for 7, 14, or 30 day plans from a hardcover price.
 * @param {number} basePrice
 * @param {7 | 14 | 30} days
 * @returns {number}
 */
export function calculateRentalPrice(basePrice, days) {
  const price = Math.max(1, Number(basePrice) || 18);
  const multiplier = days === 7 ? 0.24 : days === 30 ? 0.48 : 0.36;
  return Number((price * multiplier).toFixed(2));
}

/**
 * Computes two-letter initials from a reader's display name.
 * @param {string} displayName
 * @returns {string}
 */
export function getReaderInitials(displayName) {
  const clean = String(displayName || 'Reader').trim();
  if (!clean) return 'BV';
  const initials = clean
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => (part[0] ? part[0].toUpperCase() : ''))
    .join('');
  return initials || 'BV';
}

/**
 * Filters a list of books by search query, genre, author, mood, and format.
 * @template {{ title: string, author: string, quote: string, genre: string | any, moods: string[], isPublicDomain: boolean, stock: number }} T
 * @param {T[]} books
 * @param {{
 *   searchQuery: string,
 *   selectedGenre: string,
 *   selectedAuthor: string,
 *   selectedMood: string,
 *   selectedFormat: string
 * }} filters
 * @returns {T[]}
 */
export function filterCatalogBooks(books, filters) {
  const q = String(filters.searchQuery || '').trim().toLowerCase();
  const { selectedGenre, selectedAuthor, selectedMood, selectedFormat } = filters;

  return books.filter((book) => {
    if (selectedGenre !== 'All' && book.genre !== selectedGenre) return false;
    if (selectedAuthor !== 'All' && book.author !== selectedAuthor) return false;
    if (selectedMood !== 'All' && (!Array.isArray(book.moods) || !book.moods.includes(selectedMood))) {
      return false;
    }
    if (selectedFormat === 'Free Public Domain E-Book' && !book.isPublicDomain) return false;
    if (selectedFormat === 'Premium E-Book' && book.isPublicDomain) return false;
    if (selectedFormat === 'Buy Physical' && book.stock <= 0) return false;
    if (!q) return true;

    return (
      book.title.toLowerCase().includes(q) ||
      book.author.toLowerCase().includes(q) ||
      book.quote.toLowerCase().includes(q) ||
      String(book.genre).toLowerCase().includes(q)
    );
  });
}
