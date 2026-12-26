export type LanguageCode = 'en' | 'es' | 'fr' | 'de';

export type WordMode = 'normal' | 'hidden' | 'two-words';

export type GamePhase = 'lobby' | 'choosing' | 'drawing' | 'reveal' | 'results';

export type AvatarShape = 'squircle' | 'pebble' | 'arch' | 'cloud' | 'diamond' | 'capsule';
export type AvatarEyes = 'dots' | 'happy' | 'wink' | 'sleepy' | 'sparkle' | 'wide' | 'determined' | 'glasses-eyes';
export type AvatarMouth = 'smile' | 'grin' | 'cat' | 'o' | 'smirk' | 'tongue' | 'mustache' | 'flat';
export type AvatarAccessory = 'none' | 'beret' | 'crown' | 'headphones' | 'sprout' | 'beanie' | 'visor' | 'bowtie' | 'halo';
export type AvatarExtra = 'none' | 'blush' | 'glasses' | 'freckles' | 'monocle' | 'bandaid';

export interface AvatarConfig {
  shape: AvatarShape;
  color: string;
  eyes: AvatarEyes;
  mouth: AvatarMouth;
  accessory: AvatarAccessory;
  extra: AvatarExtra;
}

export interface RoomSettings {
  maxPlayers: number; // 2-20
  rounds: number; // 2-10
  drawTime: number; // 30-180 s
  wordChoices: number; // 1-5
  hints: number; // 0-5
  wordMode: WordMode;
  language: LanguageCode;
  customWords: string; // raw comma/newline separated text entered by host
  customWordsOnly: boolean;
}

export interface PlayerPublic {
  id: string;
  nickname: string;
  avatar: AvatarConfig;
  score: number;
  roundScore: number; // points earned in the latest turn
  isHost: boolean;
  isDrawing: boolean;
  hasGuessed: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  voteKickCount: number;
  votedToKick: boolean; // relative to the viewer? We'll track voters separately via map or per-socket payload
}

export interface VoteKickInfo {
  targetId: string;
  targetName: string;
  voterIds: string[];
  required: number;
}

export type ChatMessageKind = 'chat' | 'guess' | 'close' | 'correct' | 'system' | 'guessed-only';

export interface ChatMessage {
  id: string;
  kind: ChatMessageKind;
  senderId?: string;
  senderName?: string;
  senderColor?: string;
  text: string;
  timestamp: number;
  points?: number;
}

export interface StrokePoint {
  x: number;
  y: number;
}

export type DrawTool = 'brush' | 'eraser' | 'fill';

export interface StrokeStartAction {
  type: 'stroke';
  id: string;
  tool: 'brush' | 'eraser';
  color: string;
  size: number;
  points: StrokePoint[];
}

export interface FillAction {
  type: 'fill';
  id: string;
  color: string;
  x: number;
  y: number;
}

export interface ClearAction {
  type: 'clear';
  id: string;
}

export type DrawAction = StrokeStartAction | FillAction | ClearAction;

export interface StrokeBatchPayload {
  strokeId: string;
  tool: 'brush' | 'eraser';
  color: string;
  size: number;
  points: StrokePoint[];
  isStart: boolean;
  isEnd: boolean;
}

export interface RevealInfo {
  word: string;
  reason: 'time' | 'all-guessed' | 'drawer-left' | 'drawer-timeout';
  scores: Array<{ playerId: string; nickname: string; delta: number; total: number }>;
  drawerId: string | null;
}

export interface RoomSnapshot {
  code: string;
  isPublic: boolean;
  phase: GamePhase;
  settings: RoomSettings;
  players: PlayerPublic[];
  round: number;
  totalRounds: number;
  drawerId: string | null;
  phaseEndsAt: number | null; // epoch ms
  phaseDuration: number; // seconds
  wordDisplay: string | null; // blanks with revealed hints, or '???' in hidden mode, or actual word for drawer/reveal
  wordLengthHint: number | null; // null if hidden mode for guessers
  wordChoices: string[] | null; // ONLY sent to the current drawer during choosing phase
  hasSecretWord: boolean;
  revealInfo: RevealInfo | null;
  customWordCount: number;
  voteKicks: VoteKickInfo[];
  results: Array<{
    playerId: string;
    nickname: string;
    avatar: AvatarConfig;
    score: number;
    rank: number;
  }> | null;
  serverTime: number;
}

export interface JoinResultOk {
  ok: true;
  playerId: string;
  sessionToken: string;
  room: RoomSnapshot;
  canvasHistory: DrawAction[];
  messages: ChatMessage[];
}

export interface JoinResultErr {
  ok: false;
  error: string;
}

export type JoinResult = JoinResultOk | JoinResultErr;

export interface SimpleResult {
  ok: boolean;
  error?: string;
}

export interface ClientProfile {
  nickname: string;
  avatar: AvatarConfig;
  language: LanguageCode;
}

// Socket.IO typed event maps
export interface ClientToServerEvents {
  'room:createPrivate': (payload: { profile: ClientProfile }, cb: (res: JoinResult) => void) => void;
  'room:joinPublic': (payload: { profile: ClientProfile }, cb: (res: JoinResult) => void) => void;
  'room:joinByCode': (payload: { code: string; profile: ClientProfile }, cb: (res: JoinResult) => void) => void;
  'room:reconnect': (payload: { code: string; sessionToken: string }, cb: (res: JoinResult) => void) => void;
  'room:leave': (cb?: (res: SimpleResult) => void) => void;
  'room:updateSettings': (payload: { settings: Partial<RoomSettings> }, cb?: (res: SimpleResult) => void) => void;
  'game:start': (cb?: (res: SimpleResult) => void) => void;
  'game:pickWord': (payload: { wordIndex: number }, cb?: (res: SimpleResult) => void) => void;
  'game:returnToLobby': (cb?: (res: SimpleResult) => void) => void;
  'canvas:strokeBatch': (payload: StrokeBatchPayload) => void;
  'canvas:fill': (payload: { color: string; x: number; y: number }) => void;
  'canvas:undo': () => void;
  'canvas:clear': () => void;
  'chat:send': (payload: { text: string }, cb?: (res: SimpleResult) => void) => void;
  'player:voteKick': (payload: { targetId: string }, cb?: (res: SimpleResult) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'room:closed': (payload: { reason: string }) => void;
  'player:kicked': (payload: { reason: string }) => void;
  'canvas:strokeBatch': (payload: StrokeBatchPayload) => void;
  'canvas:fill': (payload: FillAction) => void;
  'canvas:clear': (payload: ClearAction) => void;
  'canvas:sync': (payload: { history: DrawAction[] }) => void;
  'chat:message': (message: ChatMessage) => void;
  'sound:event': (payload: { type: 'tick' | 'correct' | 'close' | 'turn-start' | 'turn-end' | 'game-over' | 'join' | 'hint' }) => void;
  'toast:notify': (payload: { kind: 'info' | 'warn' | 'error' | 'success'; text: string }) => void;
}

// Logical canvas constants
export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 600;
export const BRUSH_SIZES = [4, 10, 20, 36] as const;

export const CHOOSING_DURATION_S = 15;
export const REVEAL_DURATION_S = 5;
export const RECONNECT_GRACE_MS = 30_000;
export const DRAWER_DISCONNECT_TURN_GRACE_MS = 10_000;

export const SETTINGS_LIMITS = {
  maxPlayers: { min: 2, max: 20, default: 8 },
  rounds: { min: 2, max: 10, default: 3 },
  drawTime: { min: 30, max: 180, default: 80 },
  wordChoices: { min: 1, max: 5, default: 3 },
  hints: { min: 0, max: 5, default: 2 },
} as const;

export const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  rounds: 3,
  drawTime: 80,
  wordChoices: 3,
  hints: 2,
  wordMode: 'normal',
  language: 'en',
  customWords: '',
  customWordsOnly: false,
};

export const AVATAR_COLORS = [
  '#FF595E', // coral
  '#FF924C', // tangerine
  '#FFB703', // marigold
  '#10B981', // mint
  '#06B6D4', // teal
  '#2563EB', // cobalt
  '#7C3AED', // plum
  '#EC4899', // raspberry
  '#64748B', // slate
  '#F59E0B', // amber
] as const;

export const STUDIO_PALETTE = [
  '#1B1B24', // ink black
  '#FFFFFF', // studio white
  '#9CA3AF', // warm gray
  '#4B5563', // charcoal
  '#7F1D1D', // deep crimson
  '#EF4444', // coral red
  '#F97316', // orange
  '#F59E0B', // amber
  '#FDE047', // sunny yellow
  '#84CC16', // lime
  '#10B981', // mint green
  '#047857', // forest
  '#06B6D4', // cyan
  '#38BDF8', // sky
  '#2563EB', // cobalt
  '#1E3A8A', // navy
  '#7C3AED', // violet
  '#C084FC', // lavender
  '#EC4899', // magenta
  '#FDA4AF', // blush
  '#92400E', // espresso
  '#FDE68A', // peach cream
] as const;

export const LANGUAGES: Array<{ code: LanguageCode; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  shape: 'squircle',
  color: '#2563EB',
  eyes: 'sparkle',
  mouth: 'smile',
  accessory: 'beret',
  extra: 'blush',
};
