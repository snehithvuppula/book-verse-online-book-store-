/**
 * Pure JavaScript library analytics helpers for BOOK VERSE shelf & Flex Card metrics.
 */

/**
 * Summarizes shelf items into completed count, currently reading count,
 * pre-owned count, and estimated reading hours.
 * @param {Array<{
 *   status: string,
 *   isPreOwned?: boolean,
 *   currentPage?: number,
 *   totalPages?: number,
 *   genre?: string
 * }>} shelfItems
 * @returns {{
 *   totalShelfItems: number,
 *   completedCount: number,
 *   currentlyReadingCount: number,
 *   preOwnedCount: number,
 *   estimatedHoursRead: number
 * }}
 */
export function summarizeLibraryStats(shelfItems) {
  let completedCount = 0;
  let currentlyReadingCount = 0;
  let preOwnedCount = 0;
  let loggedPages = 0;

  for (const item of shelfItems) {
    if (item.isPreOwned) preOwnedCount += 1;
    if (item.status === 'completed') {
      completedCount += 1;
      loggedPages += Math.max(0, Number(item.totalPages) || 0);
    } else if (item.status === 'currently_reading') {
      currentlyReadingCount += 1;
      loggedPages += Math.max(0, Number(item.currentPage) || 0);
    }
  }

  // Average ~35 pages/hour reading pace
  const estimatedHoursRead = Math.round((loggedPages / 35) * 10) / 10;

  return {
    totalShelfItems: shelfItems.length,
    completedCount,
    currentlyReadingCount,
    preOwnedCount,
    estimatedHoursRead,
  };
}

/**
 * Computes the reader's most frequent genres sorted by volume count.
 * @param {Array<{ genre?: string }>} shelfItems
 * @param {number} [limit=3]
 * @returns {Array<{ genre: string, count: number }>}
 */
export function getTopGenres(shelfItems, limit = 3) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const item of shelfItems) {
    const g = String(item.genre || 'Fiction').trim() || 'Fiction';
    counts.set(g, (counts.get(g) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([genre, count]) => ({ genre, count }));
}
