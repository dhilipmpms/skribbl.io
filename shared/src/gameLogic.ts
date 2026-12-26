import type { WordMode } from './types.js';

/**
 * Normalizes a word or guess for comparison:
 * - trims outer whitespace
 * - collapses internal whitespace runs to a single space
 * - lowercases
 */
export function normalizeGuess(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Strips accents/diacritics for lenient multilingual matching (e.g., café vs cafe)
 */
export function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Computes standard Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1, // insertion
        prev[j] + 1, // deletion
        prev[j - 1] + cost // substitution
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export type GuessMatchResult = 'correct' | 'close' | 'wrong';

/**
 * Checks a player's guess against the target secret word.
 * - Case-insensitive and ignores extra spaces.
 * - Also treats accent-insensitive exact match as correct.
 * - Exactly 1 edit away (distance === 1) returns 'close' (for normalized word length >= 2).
 */
export function evaluateGuess(rawGuess: string, rawTarget: string): GuessMatchResult {
  const guess = stripDiacritics(normalizeGuess(rawGuess));
  const target = stripDiacritics(normalizeGuess(rawTarget));

  if (!guess || !target) return 'wrong';
  if (guess === target) return 'correct';

  if (target.length >= 2 && levenshteinDistance(guess, target) === 1) {
    return 'close';
  }
  return 'wrong';
}

/**
 * Calculates guesser points:
 *   100 + round(400 * timeLeft / drawTime)
 * Clamped safely so timeLeft is within [0, drawTime].
 */
export function calculateGuesserPoints(timeLeft: number, drawTime: number): number {
  if (drawTime <= 0) return 100;
  const clamped = Math.max(0, Math.min(drawTime, timeLeft));
  return 100 + Math.round((400 * clamped) / drawTime);
}

/**
 * Calculates drawer points:
 *   round(averageGuesserPoints * fractionWhoGuessed)
 */
export function calculateDrawerPoints(
  guesserScores: number[],
  totalEligibleGuessers: number
): number {
  if (guesserScores.length === 0 || totalEligibleGuessers <= 0) return 0;
  const sum = guesserScores.reduce((acc, s) => acc + s, 0);
  const avg = sum / guesserScores.length;
  const fraction = Math.min(1, guesserScores.length / totalEligibleGuessers);
  return Math.round(avg * fraction);
}

/**
 * Returns indices of revealable letter positions (excludes spaces, hyphens, apostrophes).
 */
export function getRevealableIndices(word: string): number[] {
  const indices: number[] = [];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ch !== ' ' && ch !== '-' && ch !== "'") {
      indices.push(i);
    }
  }
  return indices;
}

/**
 * Returns the maximum number of letters allowed to be revealed as hints.
 * Strictly never more than half the letter count of the word.
 */
export function maxHintLetters(word: string): number {
  const count = getRevealableIndices(word).length;
  return Math.floor(count / 2);
}

/**
 * Returns the effective number of hint reveals for a given word and setting.
 */
export function effectiveHintCount(word: string, requestedHints: number): number {
  const maxAllowed = maxHintLetters(word);
  return Math.max(0, Math.min(Math.floor(requestedHints), maxAllowed));
}

/**
 * Calculates elapsed-second offsets within drawTime when each hint should fire.
 * Evenly spaced across the draw duration, e.g. for drawTime=80, hints=2 -> [27, 53].
 */
export function calculateHintSchedule(drawTime: number, hintCount: number): number[] {
  if (hintCount <= 0 || drawTime <= 0) return [];
  const times: number[] = [];
  for (let i = 1; i <= hintCount; i++) {
    const t = Math.round((drawTime * i) / (hintCount + 1));
    if (t > 0 && t < drawTime) {
      times.push(t);
    }
  }
  return times;
}

/**
 * Formats the displayed word string for guessers based on word mode and revealed indices.
 * - `hidden`: never leaks letter count or word boundaries before reveal; returns '???'.
 *   If hints are revealed in hidden mode, wait — in hidden mode, showing positions would reveal length!
 *   So in hidden mode we keep it completely masked as '???' (or show revealed count subtly via hint letters without length).
 *   Actually displaying revealed letters without underscores (e.g. `???`) preserves hidden length strictly!
 * - `normal` / `two-words`: renders underscores for hidden letters, keeps spaces/hyphens, shows revealed letters.
 */
export function formatWordDisplay(
  word: string,
  revealedIndices: ReadonlySet<number>,
  mode: WordMode,
  showFull: boolean
): string {
  if (showFull) return word;
  if (mode === 'hidden') {
    if (revealedIndices.size === 0) return '???';
    // Reveal hint letters as scattered clues without leaking word length!
    const hinted = Array.from(revealedIndices)
      .sort((a, b) => a - b)
      .map((i) => word[i]?.toUpperCase() ?? '')
      .filter(Boolean);
    return hinted.length > 0 ? `???  (${hinted.join(' · ')})` : '???';
  }

  let out = '';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ch === ' ') {
      out += '  ';
    } else if (ch === '-' || ch === "'") {
      out += ch;
    } else if (revealedIndices.has(i)) {
      out += ch;
    } else {
      out += '_';
    }
  }
  return out;
}

/**
 * Parses custom words entered by host (comma or newline separated),
 * trims, deduplicates case-insensitively, and filters invalid lengths.
 */
export function parseCustomWords(raw: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const parts = raw.split(/[,\n\r;]+/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const cleaned = part.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || cleaned.length > 36) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 250) break;
  }
  return result;
}
