import {
  AVATAR_COLORS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DEFAULT_AVATAR,
  SETTINGS_LIMITS,
  type AvatarAccessory,
  type AvatarConfig,
  type AvatarExtra,
  type AvatarEyes,
  type AvatarMouth,
  type AvatarShape,
  type ClientProfile,
  type LanguageCode,
  type RoomSettings,
  type StrokeBatchPayload,
  type StrokePoint,
  type WordMode,
} from '@skribbl/shared';

const VALID_SHAPES = new Set<AvatarShape>(['squircle', 'pebble', 'arch', 'cloud', 'diamond', 'capsule']);
const VALID_EYES = new Set<AvatarEyes>(['dots', 'happy', 'wink', 'sleepy', 'sparkle', 'wide', 'determined', 'glasses-eyes']);
const VALID_MOUTHS = new Set<AvatarMouth>(['smile', 'grin', 'cat', 'o', 'smirk', 'tongue', 'mustache', 'flat']);
const VALID_ACCESSORIES = new Set<AvatarAccessory>(['none', 'beret', 'crown', 'headphones', 'sprout', 'beanie', 'visor', 'bowtie', 'halo']);
const VALID_EXTRAS = new Set<AvatarExtra>(['none', 'blush', 'glasses', 'freckles', 'monocle', 'bandaid']);
const VALID_LANGUAGES = new Set<LanguageCode>(['en', 'es', 'fr', 'de']);
const VALID_WORD_MODES = new Set<WordMode>(['normal', 'hidden', 'two-words']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, maxLen);
}

export function sanitizeNickname(input: unknown): string {
  const cleaned = sanitizeText(input, 20);
  return cleaned.length >= 1 ? cleaned : `Artist${Math.floor(100 + Math.random() * 900)}`;
}

export function sanitizeLanguage(input: unknown): LanguageCode {
  if (typeof input === 'string' && VALID_LANGUAGES.has(input as LanguageCode)) {
    return input as LanguageCode;
  }
  return 'en';
}

export function sanitizeColor(input: unknown, fallback = '#1B1B24'): string {
  if (typeof input === 'string' && HEX_COLOR_RE.test(input.trim())) {
    return input.trim().toUpperCase();
  }
  return fallback;
}

export function sanitizeAvatar(input: unknown): AvatarConfig {
  if (!input || typeof input !== 'object') return { ...DEFAULT_AVATAR };
  const raw = input as Partial<AvatarConfig>;
  return {
    shape: raw.shape && VALID_SHAPES.has(raw.shape) ? raw.shape : DEFAULT_AVATAR.shape,
    color:
      typeof raw.color === 'string' && (AVATAR_COLORS as readonly string[]).includes(raw.color)
        ? raw.color
        : sanitizeColor(raw.color, DEFAULT_AVATAR.color),
    eyes: raw.eyes && VALID_EYES.has(raw.eyes) ? raw.eyes : DEFAULT_AVATAR.eyes,
    mouth: raw.mouth && VALID_MOUTHS.has(raw.mouth) ? raw.mouth : DEFAULT_AVATAR.mouth,
    accessory: raw.accessory && VALID_ACCESSORIES.has(raw.accessory) ? raw.accessory : DEFAULT_AVATAR.accessory,
    extra: raw.extra && VALID_EXTRAS.has(raw.extra) ? raw.extra : DEFAULT_AVATAR.extra,
  };
}

export function sanitizeProfile(input: unknown): ClientProfile | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<ClientProfile>;
  return {
    nickname: sanitizeNickname(raw.nickname),
    avatar: sanitizeAvatar(raw.avatar),
    language: sanitizeLanguage(raw.language),
  };
}

export function sanitizeRoomCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 8) return null;
  return cleaned;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function sanitizeSettingsPatch(
  current: RoomSettings,
  patch: unknown
): RoomSettings {
  if (!patch || typeof patch !== 'object') return { ...current };
  const raw = patch as Partial<RoomSettings>;
  const next: RoomSettings = { ...current };

  if ('maxPlayers' in raw) {
    next.maxPlayers = clampInt(
      raw.maxPlayers,
      SETTINGS_LIMITS.maxPlayers.min,
      SETTINGS_LIMITS.maxPlayers.max,
      current.maxPlayers
    );
  }
  if ('rounds' in raw) {
    next.rounds = clampInt(
      raw.rounds,
      SETTINGS_LIMITS.rounds.min,
      SETTINGS_LIMITS.rounds.max,
      current.rounds
    );
  }
  if ('drawTime' in raw) {
    next.drawTime = clampInt(
      raw.drawTime,
      SETTINGS_LIMITS.drawTime.min,
      SETTINGS_LIMITS.drawTime.max,
      current.drawTime
    );
  }
  if ('wordChoices' in raw) {
    next.wordChoices = clampInt(
      raw.wordChoices,
      SETTINGS_LIMITS.wordChoices.min,
      SETTINGS_LIMITS.wordChoices.max,
      current.wordChoices
    );
  }
  if ('hints' in raw) {
    next.hints = clampInt(
      raw.hints,
      SETTINGS_LIMITS.hints.min,
      SETTINGS_LIMITS.hints.max,
      current.hints
    );
  }
  if ('wordMode' in raw && typeof raw.wordMode === 'string' && VALID_WORD_MODES.has(raw.wordMode as WordMode)) {
    next.wordMode = raw.wordMode as WordMode;
  }
  if ('language' in raw) {
    next.language = sanitizeLanguage(raw.language);
  }
  if ('customWords' in raw && typeof raw.customWords === 'string') {
    next.customWords = raw.customWords.slice(0, 6000);
  }
  if ('customWordsOnly' in raw && typeof raw.customWordsOnly === 'boolean') {
    next.customWordsOnly = raw.customWordsOnly;
  }

  return next;
}

export function sanitizePoint(raw: unknown): StrokePoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as { x?: unknown; y?: unknown };
  if (typeof p.x !== 'number' || typeof p.y !== 'number') return null;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  return {
    x: Math.max(0, Math.min(CANVAS_WIDTH, Math.round(p.x * 10) / 10)),
    y: Math.max(0, Math.min(CANVAS_HEIGHT, Math.round(p.y * 10) / 10)),
  };
}

export function sanitizeStrokeBatch(raw: unknown): StrokeBatchPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<StrokeBatchPayload>;
  if (typeof b.strokeId !== 'string' || b.strokeId.length < 1 || b.strokeId.length > 64) {
    return null;
  }
  if (b.tool !== 'brush' && b.tool !== 'eraser') return null;
  const size = typeof b.size === 'number' && Number.isFinite(b.size)
    ? Math.max(1, Math.min(64, Math.round(b.size)))
    : 10;
  if (!Array.isArray(b.points) || b.points.length === 0 || b.points.length > 200) {
    return null;
  }
  const points: StrokePoint[] = [];
  for (const pt of b.points) {
    const clean = sanitizePoint(pt);
    if (clean) points.push(clean);
  }
  if (points.length === 0) return null;
  return {
    strokeId: b.strokeId.slice(0, 64),
    tool: b.tool,
    color: b.tool === 'eraser' ? '#FFFFFF' : sanitizeColor(b.color, '#1B1B24'),
    size,
    points,
    isStart: Boolean(b.isStart),
    isEnd: Boolean(b.isEnd),
  };
}

/**
 * Simple sliding-window rate limiter keyed by bucket name per socket.
 */
export class SocketRateLimiter {
  private buckets = new Map<string, number[]>();

  allow(socketId: string, action: string, maxRequests: number, windowMs: number): boolean {
    const key = `${socketId}:${action}`;
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = this.buckets.get(key);
    if (!list) {
      this.buckets.set(key, [now]);
      return true;
    }
    while (list.length > 0 && list[0] <= cutoff) {
      list.shift();
    }
    if (list.length >= maxRequests) {
      return false;
    }
    list.push(now);
    return true;
  }

  clearSocket(socketId: string): void {
    const prefix = `${socketId}:`;
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) {
        this.buckets.delete(key);
      }
    }
  }
}
