import type { ReaderLevelTitle } from '../types/wtmp';

export interface ReaderTierInfo {
  title: ReaderLevelTitle;
  xp: number;
  nextThreshold: number;
  prevThreshold: number;
  progressPercent: number;
  badgeCode: string;
}

export function computeReaderXp(
  booksOwnedCount: number,
  pagesTurned: number,
  readingCapacity: number,
  pagesRead = 0,
): number {
  return Math.max(
    0,
    booksOwnedCount * 150 + pagesTurned * 5 + readingCapacity * 25 + Math.round(pagesRead * 0.5),
  );
}

export function getReaderTier(xp: number): ReaderTierInfo {
  if (xp >= 3500) {
    return {
      title: 'Grand Bibliophile',
      xp,
      nextThreshold: 5000,
      prevThreshold: 3500,
      progressPercent: Math.min(100, Math.round(((xp - 3500) / 1500) * 100)),
      badgeCode: 'IV',
    };
  }
  if (xp >= 1500) {
    return {
      title: 'Literary Connoisseur',
      xp,
      nextThreshold: 3500,
      prevThreshold: 1500,
      progressPercent: Math.min(100, Math.round(((xp - 1500) / 2000) * 100)),
      badgeCode: 'III',
    };
  }
  if (xp >= 500) {
    return {
      title: 'Chapter Explorer',
      xp,
      nextThreshold: 1500,
      prevThreshold: 500,
      progressPercent: Math.min(100, Math.round(((xp - 500) / 1000) * 100)),
      badgeCode: 'II',
    };
  }
  return {
    title: 'Page Apprentice',
    xp,
    nextThreshold: 500,
    prevThreshold: 0,
    progressPercent: Math.min(100, Math.round((xp / 500) * 100)),
    badgeCode: 'I',
  };
}
