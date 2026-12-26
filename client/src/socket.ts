import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@skribbl/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SESSION_KEY = 'skribbl_studio_session_v1';
const PROFILE_KEY = 'skribbl_studio_profile_v1';

export interface SavedSession {
  code: string;
  sessionToken: string;
  playerId: string;
}

export function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (typeof parsed.code === 'string' && typeof parsed.sessionToken === 'string' && typeof parsed.playerId === 'string') {
      return { code: parsed.code, sessionToken: parsed.sessionToken, playerId: parsed.playerId };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProfile<T>(profile: T): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadProfile<T>(): T | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function createSocket(): TypedClientSocket {
  const url = import.meta.env.VITE_SERVER_URL ?? undefined;
  return io(url, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 600,
    reconnectionDelayMax: 3000,
  });
}
