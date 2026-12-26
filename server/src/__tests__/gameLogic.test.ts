import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDrawerPoints,
  calculateGuesserPoints,
  calculateHintSchedule,
  effectiveHintCount,
  evaluateGuess,
  formatWordDisplay,
  levenshteinDistance,
  maxHintLetters,
  normalizeGuess,
  parseCustomWords,
} from '@skribbl/shared';
import {
  sanitizeColor,
  sanitizeNickname,
  sanitizeRoomCode,
  sanitizeSettingsPatch,
  sanitizeStrokeBatch,
  SocketRateLimiter,
} from '../validation.js';
import { DEFAULT_SETTINGS } from '@skribbl/shared';

describe('Guess normalization and matching', () => {
  it('ignores case and extra spaces', () => {
    assert.equal(normalizeGuess('   Ice   Cream  '), 'ice cream');
    assert.equal(evaluateGuess('  BANANA  ', 'banana'), 'correct');
    assert.equal(evaluateGuess('HOT   AIR   balloon', 'hot air balloon'), 'correct');
  });

  it('handles diacritics leniently', () => {
    assert.equal(evaluateGuess('cafe', 'café'), 'correct');
    assert.equal(evaluateGuess('PINATA', 'piñata'), 'correct');
  });

  it('detects exactly one edit away as close', () => {
    assert.equal(levenshteinDistance('banan', 'banana'), 1);
    assert.equal(evaluateGuess('banan', 'banana'), 'close'); // deletion
    assert.equal(evaluateGuess('bananaz', 'banana'), 'close'); // insertion
    assert.equal(evaluateGuess('banama', 'banana'), 'close'); // substitution
    assert.equal(evaluateGuess('rocke', 'rocket'), 'close');
  });

  it('returns wrong for 2+ edits away or blank guesses', () => {
    assert.equal(evaluateGuess('bana', 'banana'), 'wrong');
    assert.equal(evaluateGuess('giraffe', 'rocket'), 'wrong');
    assert.equal(evaluateGuess('   ', 'banana'), 'wrong');
    assert.equal(evaluateGuess('x', 'a'), 'wrong'); // 1-char target should not trigger close
  });
});

describe('Scoring calculations', () => {
  it('calculates guesser points as 100 + round(400 * timeLeft / drawTime)', () => {
    assert.equal(calculateGuesserPoints(80, 80), 500);
    assert.equal(calculateGuesserPoints(40, 80), 300);
    assert.equal(calculateGuesserPoints(0, 80), 100);
    assert.equal(calculateGuesserPoints(20, 60), 100 + Math.round((400 * 20) / 60)); // 233
  });

  it('clamps out-of-range timeLeft safely', () => {
    assert.equal(calculateGuesserPoints(120, 80), 500);
    assert.equal(calculateGuesserPoints(-5, 80), 100);
  });

  it('calculates drawer points as round(avgGuesserPoints * fractionWhoGuessed)', () => {
    assert.equal(calculateDrawerPoints([], 4), 0);
    assert.equal(calculateDrawerPoints([500, 300], 2), 400); // avg 400 * 1.0
    assert.equal(calculateDrawerPoints([500, 300], 4), 200); // avg 400 * 0.5
    assert.equal(calculateDrawerPoints([400], 3), 133); // round(400 * 1/3)
    assert.equal(calculateDrawerPoints([300], 0), 0);
  });
});

describe('Hints and word display', () => {
  it('never allows revealing more than half the letters', () => {
    assert.equal(maxHintLetters('cat'), 1); // floor(3/2) = 1
    assert.equal(maxHintLetters('banana'), 3); // floor(6/2) = 3
    assert.equal(maxHintLetters('ice cream'), 4); // 8 letters -> floor(8/2) = 4
    assert.equal(effectiveHintCount('cat', 5), 1);
    assert.equal(effectiveHintCount('banana', 5), 3);
    assert.equal(effectiveHintCount('banana', 0), 0);
  });

  it('schedules hints evenly across draw time', () => {
    assert.deepEqual(calculateHintSchedule(80, 0), []);
    assert.deepEqual(calculateHintSchedule(80, 1), [40]);
    assert.deepEqual(calculateHintSchedule(90, 2), [30, 60]);
    assert.deepEqual(calculateHintSchedule(80, 3), [20, 40, 60]);
  });

  it('formats normal, two-words, and hidden word modes safely', () => {
    assert.equal(formatWordDisplay('rocket', new Set(), 'normal', false), '______');
    assert.equal(formatWordDisplay('rocket', new Set([0, 4]), 'normal', false), 'r___e_');
    assert.equal(formatWordDisplay('ice cream', new Set([0]), 'two-words', false), 'i__  _____');
    assert.equal(formatWordDisplay('rocket', new Set(), 'hidden', false), '???');
    // Hidden mode with hint shows clue letters without leaking underscores/length
    const hiddenWithHint = formatWordDisplay('rocket', new Set([1]), 'hidden', false);
    assert.ok(hiddenWithHint.startsWith('???'));
    assert.ok(!hiddenWithHint.includes('_'));
    assert.ok(hiddenWithHint.includes('O'));
    assert.equal(formatWordDisplay('rocket', new Set(), 'hidden', true), 'rocket');
  });
});

describe('Custom words parser and server validation', () => {
  it('parses, trims, deduplicates, and filters custom words', () => {
    const words = parseCustomWords('avocado toast, Avocado Toast;\nneon sign\nx\nukulele');
    assert.deepEqual(words, ['avocado toast', 'neon sign', 'ukulele']);
  });

  it('sanitizes nickname, color, room code, and clamps settings', () => {
    assert.equal(sanitizeNickname('  Alice\u0000  '), 'Alice');
    assert.equal(sanitizeColor('#ff595e'), '#FF595E');
    assert.equal(sanitizeColor('not-a-color', '#1B1B24'), '#1B1B24');
    assert.equal(sanitizeRoomCode('ab-12 cd'), 'AB12CD');
    assert.equal(sanitizeRoomCode('x'), null);

    const patched = sanitizeSettingsPatch(DEFAULT_SETTINGS, {
      maxPlayers: 99,
      rounds: 1,
      drawTime: 999,
      wordChoices: 12,
      hints: -3,
      wordMode: 'two-words',
    });
    assert.equal(patched.maxPlayers, 20);
    assert.equal(patched.rounds, 2);
    assert.equal(patched.drawTime, 180);
    assert.equal(patched.wordChoices, 5);
    assert.equal(patched.hints, 0);
    assert.equal(patched.wordMode, 'two-words');
  });

  it('clamps canvas stroke coordinates to logical bounds', () => {
    const batch = sanitizeStrokeBatch({
      strokeId: 's1',
      tool: 'brush',
      color: '#2563eb',
      size: 100,
      isStart: true,
      isEnd: false,
      points: [{ x: -50, y: 9999 }, { x: 100.25, y: 200.75 }],
    });
    assert.ok(batch);
    assert.equal(batch.size, 64);
    assert.equal(batch.color, '#2563EB');
    assert.deepEqual(batch.points[0], { x: 0, y: 600 });
    assert.deepEqual(batch.points[1], { x: 100.3, y: 200.8 });
  });

  it('enforces sliding-window rate limits per socket', () => {
    const limiter = new SocketRateLimiter();
    assert.equal(limiter.allow('sock1', 'chat', 2, 1000), true);
    assert.equal(limiter.allow('sock1', 'chat', 2, 1000), true);
    assert.equal(limiter.allow('sock1', 'chat', 2, 1000), false);
    assert.equal(limiter.allow('sock2', 'chat', 2, 1000), true);
    limiter.clearSocket('sock1');
    assert.equal(limiter.allow('sock1', 'chat', 2, 1000), true);
  });
});
