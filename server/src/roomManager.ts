import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  calculateDrawerPoints,
  calculateGuesserPoints,
  calculateHintSchedule,
  CHOOSING_DURATION_S,
  DEFAULT_SETTINGS,
  DRAWER_DISCONNECT_TURN_GRACE_MS,
  effectiveHintCount,
  evaluateGuess,
  formatWordDisplay,
  getRevealableIndices,
  parseCustomWords,
  RECONNECT_GRACE_MS,
  REVEAL_DURATION_S,
  type ChatMessage,
  type ClientProfile,
  type ClientToServerEvents,
  type DrawAction,
  type GamePhase,
  type JoinResult,
  type PlayerPublic,
  type RevealInfo,
  type RoomSettings,
  type RoomSnapshot,
  type ServerToClientEvents,
  type SimpleResult,
  type StrokeBatchPayload,
  type VoteKickInfo,
} from '@skribbl/shared';
import {
  sanitizeColor,
  sanitizePoint,
  sanitizeRoomCode,
  sanitizeSettingsPatch,
  sanitizeStrokeBatch,
  sanitizeText,
} from './validation.js';
import { pickWordChoices } from './words.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

interface InternalPlayer {
  id: string;
  sessionToken: string;
  socketId: string | null;
  nickname: string;
  avatar: ClientProfile['avatar'];
  score: number;
  roundScore: number;
  isHost: boolean;
  hasGuessed: boolean;
  guessScoreThisTurn: number;
  connected: boolean;
  disconnectedAt: number | null;
  reconnectTimer: NodeJS.Timeout | null;
  joinedAt: number;
}

interface InternalRoom {
  code: string;
  isPublic: boolean;
  phase: GamePhase;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  playerOrder: string[];
  round: number;
  drawnThisRound: Set<string>;
  drawerId: string | null;
  usedWords: Set<string>;
  wordChoices: string[];
  secretWord: string | null;
  revealedIndices: Set<number>;
  phaseEndsAt: number | null;
  phaseDuration: number;
  drawStartedAt: number | null;
  phaseTimer: NodeJS.Timeout | null;
  hintTimers: NodeJS.Timeout[];
  tickTimer: NodeJS.Timeout | null;
  drawerGraceTimer: NodeJS.Timeout | null;
  canvasHistory: DrawAction[];
  messages: ChatMessage[];
  revealInfo: RevealInfo | null;
  results: RoomSnapshot['results'];
  voteKicks: Map<string, Set<string>>; // targetId -> set of voterIds
  eligibleGuessersThisTurn: number;
  lastActivityAt: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CANVAS_HISTORY = 600;
const MAX_MESSAGES = 120;

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketToPlayer = new Map<string, { code: string; playerId: string }>();

  constructor(private io: TypedIO) {}

  getRoomCount(): number {
    return this.rooms.size;
  }

  getPlayerCount(): number {
    let total = 0;
    for (const r of this.rooms.values()) {
      for (const p of r.players.values()) {
        if (p.connected) total++;
      }
    }
    return total;
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
  }

  private generateId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }

  private createRoom(isPublic: boolean, language: RoomSettings['language']): InternalRoom {
    const code = this.generateCode();
    const room: InternalRoom = {
      code,
      isPublic,
      phase: 'lobby',
      settings: { ...DEFAULT_SETTINGS, language },
      players: new Map(),
      playerOrder: [],
      round: 0,
      drawnThisRound: new Set(),
      drawerId: null,
      usedWords: new Set(),
      wordChoices: [],
      secretWord: null,
      revealedIndices: new Set(),
      phaseEndsAt: null,
      phaseDuration: 0,
      drawStartedAt: null,
      phaseTimer: null,
      hintTimers: [],
      tickTimer: null,
      drawerGraceTimer: null,
      canvasHistory: [],
      messages: [],
      revealInfo: null,
      results: null,
      voteKicks: new Map(),
      eligibleGuessersThisTurn: 0,
      lastActivityAt: Date.now(),
    };
    this.rooms.set(code, room);
    return room;
  }

  private addPlayer(room: InternalRoom, socket: TypedSocket, profile: ClientProfile): InternalPlayer {
    const isFirst = room.players.size === 0;
    const player: InternalPlayer = {
      id: this.generateId('p'),
      sessionToken: crypto.randomBytes(18).toString('hex'),
      socketId: socket.id,
      nickname: this.ensureUniqueNickname(room, profile.nickname),
      avatar: profile.avatar,
      score: 0,
      roundScore: 0,
      isHost: isFirst,
      hasGuessed: false,
      guessScoreThisTurn: 0,
      connected: true,
      disconnectedAt: null,
      reconnectTimer: null,
      joinedAt: Date.now(),
    };
    room.players.set(player.id, player);
    room.playerOrder.push(player.id);
    this.socketToPlayer.set(socket.id, { code: room.code, playerId: player.id });
    socket.join(room.code);
    room.lastActivityAt = Date.now();
    return player;
  }

  private ensureUniqueNickname(room: InternalRoom, base: string, excludeId?: string): string {
    const taken = new Set<string>();
    for (const p of room.players.values()) {
      if (p.id !== excludeId) taken.add(p.nickname.toLowerCase());
    }
    if (!taken.has(base.toLowerCase())) return base;
    for (let i = 2; i < 99; i++) {
      const suffix = ` ${i}`;
      const candidate = base.slice(0, 20 - suffix.length) + suffix;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return base;
  }

  private getConnectedPlayers(room: InternalRoom): InternalPlayer[] {
    return room.playerOrder
      .map((id) => room.players.get(id))
      .filter((p): p is InternalPlayer => Boolean(p && p.connected));
  }

  private buildVoteKickInfo(room: InternalRoom): VoteKickInfo[] {
    const connectedCount = this.getConnectedPlayers(room).length;
    const required = Math.floor(connectedCount / 2) + 1;
    const infos: VoteKickInfo[] = [];
    for (const [targetId, voters] of room.voteKicks.entries()) {
      const target = room.players.get(targetId);
      if (!target || !target.connected) continue;
      // Only count votes from currently connected players
      const activeVoters = Array.from(voters).filter((vid) => room.players.get(vid)?.connected);
      if (activeVoters.length === 0) continue;
      infos.push({
        targetId,
        targetName: target.nickname,
        voterIds: activeVoters,
        required,
      });
    }
    return infos;
  }

  private buildSnapshotForPlayer(room: InternalRoom, viewerId: string): RoomSnapshot {
    const isDrawer = room.drawerId === viewerId;
    const showFullWord =
      room.phase === 'reveal' ||
      (room.phase === 'drawing' && isDrawer);

    let wordDisplay: string | null = null;
    let wordLengthHint: number | null = null;

    if (room.secretWord && (room.phase === 'drawing' || room.phase === 'reveal')) {
      wordDisplay = formatWordDisplay(
        room.secretWord,
        room.revealedIndices,
        room.settings.wordMode,
        showFullWord
      );
      if (showFullWord || room.settings.wordMode !== 'hidden') {
        wordLengthHint = room.secretWord.replace(/\s+/g, '').length;
      } else {
        wordLengthHint = null; // never leak length in hidden mode
      }
    }

    const voteKicks = this.buildVoteKickInfo(room);
    const voteMap = new Map(voteKicks.map((v) => [v.targetId, v]));

    const players: PlayerPublic[] = room.playerOrder
      .map((id) => room.players.get(id))
      .filter((p): p is InternalPlayer => Boolean(p))
      .map((p) => {
        const vk = voteMap.get(p.id);
        return {
          id: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          score: p.score,
          roundScore: p.roundScore,
          isHost: p.isHost,
          isDrawing: p.id === room.drawerId && (room.phase === 'choosing' || room.phase === 'drawing'),
          hasGuessed: p.hasGuessed,
          connected: p.connected,
          disconnectedAt: p.disconnectedAt,
          voteKickCount: vk ? vk.voterIds.length : 0,
          votedToKick: vk ? vk.voterIds.includes(viewerId) : false,
        };
      });

    const isHost = room.players.get(viewerId)?.isHost ?? false;

    return {
      code: room.code,
      isPublic: room.isPublic,
      phase: room.phase,
      // SECURITY: Only send raw customWords to the host outside active drawing/guessing turns
      settings:
        isHost && (room.phase === 'lobby' || room.phase === 'results')
          ? { ...room.settings }
          : { ...room.settings, customWords: '' },
      players,
      round: room.round,
      totalRounds: room.settings.rounds,
      drawerId: room.drawerId,
      phaseEndsAt: room.phaseEndsAt,
      phaseDuration: room.phaseDuration,
      wordDisplay,
      wordLengthHint,
      // SECURITY: NEVER send wordChoices to anyone except the current drawer during choosing phase
      wordChoices: room.phase === 'choosing' && isDrawer ? [...room.wordChoices] : null,
      hasSecretWord: Boolean(room.secretWord),
      revealInfo: room.revealInfo,
      customWordCount: parseCustomWords(room.settings.customWords).length,
      voteKicks,
      results: room.results,
      serverTime: Date.now(),
    };
  }

  private broadcastState(room: InternalRoom): void {
    for (const player of room.players.values()) {
      if (player.connected && player.socketId) {
        this.io.to(player.socketId).emit('room:state', this.buildSnapshotForPlayer(room, player.id));
      }
    }
  }

  private broadcastSound(
    room: InternalRoom,
    type: 'tick' | 'correct' | 'close' | 'turn-start' | 'turn-end' | 'game-over' | 'join' | 'hint'
  ): void {
    this.io.to(room.code).emit('sound:event', { type });
  }

  private pushMessage(room: InternalRoom, msg: ChatMessage, recipients?: 'all' | 'guessed-and-drawer', onlySocketId?: string): void {
    if (onlySocketId) {
      this.io.to(onlySocketId).emit('chat:message', msg);
      return;
    }

    if (recipients === 'guessed-and-drawer') {
      for (const p of room.players.values()) {
        if (p.connected && p.socketId && (p.hasGuessed || p.id === room.drawerId)) {
          this.io.to(p.socketId).emit('chat:message', msg);
        }
      }
      // Keep in room history marked as guessed-only so reconnect filters accurately
      room.messages.push(msg);
      if (room.messages.length > MAX_MESSAGES) room.messages.shift();
      return;
    }

    room.messages.push(msg);
    if (room.messages.length > MAX_MESSAGES) room.messages.shift();
    this.io.to(room.code).emit('chat:message', msg);
  }

  private pushSystemMessage(room: InternalRoom, text: string): void {
    this.pushMessage(room, {
      id: this.generateId('m'),
      kind: 'system',
      text,
      timestamp: Date.now(),
    });
  }

  private getMessagesForPlayer(room: InternalRoom, player: InternalPlayer): ChatMessage[] {
    return room.messages.filter((m) => {
      if (m.kind === 'guessed-only') {
        return player.hasGuessed || player.id === room.drawerId;
      }
      return true;
    });
  }

  private clearTimers(room: InternalRoom): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
    for (const ht of room.hintTimers) clearTimeout(ht);
    room.hintTimers = [];
  }

  private clearDrawerGrace(room: InternalRoom): void {
    if (room.drawerGraceTimer) {
      clearTimeout(room.drawerGraceTimer);
      room.drawerGraceTimer = null;
    }
  }

  private cleanupRoomIfEmpty(room: InternalRoom): void {
    if (room.players.size === 0) {
      this.clearTimers(room);
      this.clearDrawerGrace(room);
      this.rooms.delete(room.code);
    }
  }

  private leaveCurrentRoomIfAny(socket: TypedSocket): void {
    const existing = this.socketToPlayer.get(socket.id);
    if (!existing) return;
    this.removePlayer(existing.code, existing.playerId, 'left');
  }

  // ===== Public Handlers =====

  createPrivateRoom(socket: TypedSocket, profile: ClientProfile): JoinResult {
    this.leaveCurrentRoomIfAny(socket);
    const room = this.createRoom(false, profile.language);
    const player = this.addPlayer(room, socket, profile);
    this.pushSystemMessage(room, `${player.nickname} created the studio.`);
    this.broadcastState(room);
    return {
      ok: true,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: this.buildSnapshotForPlayer(room, player.id),
      canvasHistory: [...room.canvasHistory],
      messages: this.getMessagesForPlayer(room, player),
    };
  }

  joinPublicRoom(socket: TypedSocket, profile: ClientProfile): JoinResult {
    this.leaveCurrentRoomIfAny(socket);

    // Find best matching public room with open space (prefer same language & lobby/active with more players)
    const candidates = Array.from(this.rooms.values()).filter((r) => {
      if (!r.isPublic) return false;
      if (r.settings.language !== profile.language) return false;
      if (r.players.size >= r.settings.maxPlayers) return false;
      if (r.phase === 'results') return false;
      return true;
    });

    candidates.sort((a, b) => {
      // Prefer lobby first, then fuller rooms
      const aLobby = a.phase === 'lobby' ? 0 : 1;
      const bLobby = b.phase === 'lobby' ? 0 : 1;
      if (aLobby !== bLobby) return aLobby - bLobby;
      return b.players.size - a.players.size;
    });

    let room = candidates[0];
    if (!room) {
      room = this.createRoom(true, profile.language);
    }

    const player = this.addPlayer(room, socket, profile);
    this.pushSystemMessage(room, `${player.nickname} joined the room.`);
    this.broadcastSound(room, 'join');
    this.broadcastState(room);

    // If a public room hits 2 players in lobby, let players know they can start!
    return {
      ok: true,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: this.buildSnapshotForPlayer(room, player.id),
      canvasHistory: [...room.canvasHistory],
      messages: this.getMessagesForPlayer(room, player),
    };
  }

  joinByCode(socket: TypedSocket, rawCode: string, profile: ClientProfile): JoinResult {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return { ok: false, error: 'Please enter a valid room code.' };

    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: `Room "${code}" was not found.` };
    if (room.players.size >= room.settings.maxPlayers) {
      return { ok: false, error: 'That room is currently full.' };
    }

    this.leaveCurrentRoomIfAny(socket);
    const player = this.addPlayer(room, socket, profile);
    this.pushSystemMessage(room, `${player.nickname} joined the room.`);
    this.broadcastSound(room, 'join');
    this.broadcastState(room);

    return {
      ok: true,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: this.buildSnapshotForPlayer(room, player.id),
      canvasHistory: [...room.canvasHistory],
      messages: this.getMessagesForPlayer(room, player),
    };
  }

  reconnect(socket: TypedSocket, rawCode: string, sessionToken: string): JoinResult {
    const code = sanitizeRoomCode(rawCode);
    if (!code || typeof sessionToken !== 'string' || sessionToken.length < 10) {
      return { ok: false, error: 'Session expired.' };
    }
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room no longer exists.' };

    let matched: InternalPlayer | null = null;
    for (const p of room.players.values()) {
      if (p.sessionToken === sessionToken) {
        matched = p;
        break;
      }
    }
    if (!matched) return { ok: false, error: 'Session expired or you were removed.' };

    // Clean up old socket mapping if still present
    if (matched.socketId && matched.socketId !== socket.id) {
      this.socketToPlayer.delete(matched.socketId);
    }
    if (matched.reconnectTimer) {
      clearTimeout(matched.reconnectTimer);
      matched.reconnectTimer = null;
    }

    matched.socketId = socket.id;
    matched.connected = true;
    matched.disconnectedAt = null;
    this.socketToPlayer.set(socket.id, { code: room.code, playerId: matched.id });
    socket.join(room.code);
    room.lastActivityAt = Date.now();

    // If this player is the drawer who temporarily disconnected, cancel the turn-skip grace timer
    if (room.drawerId === matched.id) {
      this.clearDrawerGrace(room);
    }

    this.pushSystemMessage(room, `${matched.nickname} reconnected.`);
    this.broadcastState(room);

    return {
      ok: true,
      playerId: matched.id,
      sessionToken: matched.sessionToken,
      room: this.buildSnapshotForPlayer(room, matched.id),
      canvasHistory: [...room.canvasHistory],
      messages: this.getMessagesForPlayer(room, matched),
    };
  }

  leaveRoom(socket: TypedSocket): SimpleResult {
    const info = this.socketToPlayer.get(socket.id);
    if (!info) return { ok: true };
    socket.leave(info.code);
    this.removePlayer(info.code, info.playerId, 'left');
    return { ok: true };
  }

  handleDisconnect(socket: TypedSocket): void {
    const info = this.socketToPlayer.get(socket.id);
    if (!info) return;
    this.socketToPlayer.delete(socket.id);

    const room = this.rooms.get(info.code);
    if (!room) return;
    const player = room.players.get(info.playerId);
    if (!player) return;

    player.connected = false;
    player.socketId = null;
    player.disconnectedAt = Date.now();

    // Immediately transfer host if host disconnected and another connected player exists
    if (player.isHost) {
      this.transferHost(room, player.id);
    }

    // Start 30 s reconnect grace timer
    if (player.reconnectTimer) clearTimeout(player.reconnectTimer);
    player.reconnectTimer = setTimeout(() => {
      this.removePlayer(room.code, player.id, 'timeout');
    }, RECONNECT_GRACE_MS);

    this.pushSystemMessage(room, `${player.nickname} disconnected (30s to reconnect).`);

    // If the disconnected player is the active drawer and other players are online,
    // allow a brief grace window for page refreshes before skipping the turn.
    if (
      room.drawerId === player.id &&
      (room.phase === 'choosing' || room.phase === 'drawing')
    ) {
      const remainingConnected = this.getConnectedPlayers(room);
      if (remainingConnected.length >= 2) {
        this.clearDrawerGrace(room);
        room.drawerGraceTimer = setTimeout(() => {
          if (!room.players.get(player.id)?.connected && room.drawerId === player.id) {
            if (room.phase === 'drawing') {
              this.endDrawingPhase(room, 'drawer-left');
            } else if (room.phase === 'choosing') {
              this.advanceTurn(room);
            }
          }
        }, DRAWER_DISCONNECT_TURN_GRACE_MS);
      }
    }

    this.broadcastState(room);
  }

  private transferHost(room: InternalRoom, previousHostId: string): void {
    const prev = room.players.get(previousHostId);
    if (prev) prev.isHost = false;

    const nextHost = this.getConnectedPlayers(room).find((p) => p.id !== previousHostId);
    if (nextHost) {
      nextHost.isHost = true;
      this.pushSystemMessage(room, `${nextHost.nickname} is now the host.`);
    }
  }

  private removePlayer(code: string, playerId: string, reason: 'left' | 'timeout' | 'kicked'): void {
    const room = this.rooms.get(code);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player) return;

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }
    if (player.socketId) {
      this.socketToPlayer.delete(player.socketId);
    }

    const wasHost = player.isHost;
    const wasDrawer = room.drawerId === player.id;
    const name = player.nickname;

    room.players.delete(playerId);
    room.playerOrder = room.playerOrder.filter((id) => id !== playerId);
    room.drawnThisRound.delete(playerId);
    room.voteKicks.delete(playerId);
    for (const voters of room.voteKicks.values()) {
      voters.delete(playerId);
    }

    if (wasHost && room.players.size > 0) {
      this.transferHost(room, playerId);
    }

    if (reason === 'kicked') {
      this.pushSystemMessage(room, `${name} was vote-kicked from the room.`);
    } else if (reason === 'timeout') {
      this.pushSystemMessage(room, `${name} did not reconnect and was removed.`);
    } else {
      this.pushSystemMessage(room, `${name} left the room.`);
    }

    if (room.players.size === 0) {
      this.cleanupRoomIfEmpty(room);
      return;
    }

    // Check if game must end because fewer than 2 players remain
    const inActiveGame = room.phase === 'choosing' || room.phase === 'drawing' || room.phase === 'reveal';
    if (inActiveGame && room.players.size < 2) {
      this.clearTimers(room);
      this.clearDrawerGrace(room);
      this.pushSystemMessage(room, 'Fewer than 2 players remain — game ended.');
      this.finishGame(room);
      return;
    }

    if (wasDrawer && (room.phase === 'choosing' || room.phase === 'drawing')) {
      this.clearDrawerGrace(room);
      if (room.phase === 'drawing') {
        this.endDrawingPhase(room, 'drawer-left');
        return;
      } else {
        this.advanceTurn(room);
        return;
      }
    }

    // If a non-drawer left during drawing and everyone else has guessed, end turn early
    if (room.phase === 'drawing') {
      this.checkAllGuessed(room);
    }

    this.broadcastState(room);
  }

  updateSettings(socket: TypedSocket, patch: unknown): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (!player.isHost) return { ok: false, error: 'Only the host can change settings.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Settings can only be changed in the lobby.' };

    room.settings = sanitizeSettingsPatch(room.settings, patch);
    room.lastActivityAt = Date.now();
    this.broadcastState(room);
    return { ok: true };
  }

  startGame(socket: TypedSocket): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (!player.isHost) return { ok: false, error: 'Only the host can start the game.' };
    if (room.phase !== 'lobby' && room.phase !== 'results') {
      return { ok: false, error: 'Game is already running.' };
    }

    const connected = this.getConnectedPlayers(room);
    if (connected.length < 2) {
      return { ok: false, error: 'Need at least 2 players to start!' };
    }

    if (room.settings.customWordsOnly && parseCustomWords(room.settings.customWords).length < 1) {
      return { ok: false, error: 'Add at least 1 custom word or disable "Custom only".' };
    }

    // Reset scores & turn tracking
    for (const p of room.players.values()) {
      p.score = 0;
      p.roundScore = 0;
      p.hasGuessed = false;
      p.guessScoreThisTurn = 0;
    }
    room.round = 1;
    room.drawnThisRound.clear();
    room.usedWords.clear();
    room.revealInfo = null;
    room.results = null;
    room.canvasHistory = [];
    this.io.to(room.code).emit('canvas:clear', { type: 'clear', id: this.generateId('clr') });

    this.pushSystemMessage(room, `Game started! ${room.settings.rounds} rounds.`);
    this.advanceTurn(room);
    return { ok: true };
  }

  returnToLobby(socket: TypedSocket): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room } = ctx;
    if (room.phase !== 'results') return { ok: false, error: 'Not on results screen.' };

    this.clearTimers(room);
    this.clearDrawerGrace(room);
    room.phase = 'lobby';
    room.round = 0;
    room.drawerId = null;
    room.secretWord = null;
    room.wordChoices = [];
    room.revealedIndices.clear();
    room.revealInfo = null;
    room.results = null;
    room.phaseEndsAt = null;
    room.phaseDuration = 0;
    room.canvasHistory = [];
    for (const p of room.players.values()) {
      p.score = 0;
      p.roundScore = 0;
      p.hasGuessed = false;
      p.guessScoreThisTurn = 0;
    }
    this.io.to(room.code).emit('canvas:clear', { type: 'clear', id: this.generateId('clr') });
    this.broadcastState(room);
    return { ok: true };
  }

  private advanceTurn(room: InternalRoom): void {
    this.clearTimers(room);
    this.clearDrawerGrace(room);

    // Find connected players who haven't drawn yet this round
    let nextDrawer = this.getConnectedPlayers(room).find((p) => !room.drawnThisRound.has(p.id));

    if (!nextDrawer) {
      // Finished this round
      if (room.round >= room.settings.rounds) {
        this.finishGame(room);
        return;
      }
      room.round += 1;
      room.drawnThisRound.clear();
      nextDrawer = this.getConnectedPlayers(room)[0];
    }

    if (!nextDrawer || this.getConnectedPlayers(room).length < 2) {
      this.finishGame(room);
      return;
    }

    // Prepare choosing phase
    room.phase = 'choosing';
    room.drawerId = nextDrawer.id;
    room.drawnThisRound.add(nextDrawer.id);
    room.secretWord = null;
    room.revealedIndices.clear();
    room.revealInfo = null;
    room.canvasHistory = [];
    room.drawStartedAt = null;
    for (const p of room.players.values()) {
      p.hasGuessed = false;
      p.guessScoreThisTurn = 0;
      p.roundScore = 0;
    }

    this.io.to(room.code).emit('canvas:clear', { type: 'clear', id: this.generateId('clr') });

    const customWords = parseCustomWords(room.settings.customWords);
    room.wordChoices = pickWordChoices({
      language: room.settings.language,
      wordMode: room.settings.wordMode,
      customWords,
      customWordsOnly: room.settings.customWordsOnly,
      count: room.settings.wordChoices,
      usedWords: room.usedWords,
    });

    room.phaseDuration = CHOOSING_DURATION_S;
    room.phaseEndsAt = Date.now() + CHOOSING_DURATION_S * 1000;

    this.pushSystemMessage(room, `${nextDrawer.nickname} is choosing a word...`);
    this.broadcastState(room);

    // If only 1 choice is configured, pick it quickly or let them pick (still 15s choice screen gives drawer a breather!)
    room.phaseTimer = setTimeout(() => {
      if (room.phase === 'choosing' && room.drawerId === nextDrawer.id) {
        const autoIdx = Math.floor(Math.random() * room.wordChoices.length);
        this.startDrawingWithWord(room, room.wordChoices[autoIdx] ?? 'pencil');
      }
    }, CHOOSING_DURATION_S * 1000);
  }

  pickWord(socket: TypedSocket, wordIndex: unknown): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.phase !== 'choosing') return { ok: false, error: 'Not currently choosing a word.' };
    if (room.drawerId !== player.id) return { ok: false, error: 'Only the drawer can pick a word.' };
    if (typeof wordIndex !== 'number' || !Number.isInteger(wordIndex) || wordIndex < 0 || wordIndex >= room.wordChoices.length) {
      return { ok: false, error: 'Invalid word selection.' };
    }

    const chosen = room.wordChoices[wordIndex];
    this.startDrawingWithWord(room, chosen);
    return { ok: true };
  }

  private startDrawingWithWord(room: InternalRoom, word: string): void {
    this.clearTimers(room);

    room.phase = 'drawing';
    room.secretWord = word;
    room.usedWords.add(word.toLowerCase());
    room.wordChoices = [];
    room.revealedIndices.clear();
    room.revealInfo = null;
    room.canvasHistory = [];
    room.eligibleGuessersThisTurn = Math.max(
      1,
      this.getConnectedPlayers(room).filter((p) => p.id !== room.drawerId).length
    );

    const drawTime = room.settings.drawTime;
    room.phaseDuration = drawTime;
    room.drawStartedAt = Date.now();
    room.phaseEndsAt = room.drawStartedAt + drawTime * 1000;

    // Schedule even hints (never more than half the word!)
    const hintCount = effectiveHintCount(word, room.settings.hints);
    const schedule = calculateHintSchedule(drawTime, hintCount);
    const revealable = getRevealableIndices(word);
    // Shuffle revealable order so revealed letters feel playful & unpredictable
    for (let i = revealable.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [revealable[i], revealable[j]] = [revealable[j], revealable[i]];
    }

    schedule.forEach((sec, idx) => {
      const indexToReveal = revealable[idx];
      if (indexToReveal === undefined) return;
      const timer = setTimeout(() => {
        if (room.phase !== 'drawing' || !room.secretWord) return;
        room.revealedIndices.add(indexToReveal);
        this.broadcastSound(room, 'hint');
        this.broadcastState(room);
      }, sec * 1000);
      room.hintTimers.push(timer);
    });

    // Countdown tick warning during final 10 seconds
    room.tickTimer = setInterval(() => {
      if (room.phase !== 'drawing' || !room.phaseEndsAt) return;
      const left = Math.ceil((room.phaseEndsAt - Date.now()) / 1000);
      if (left > 0 && left <= 10) {
        this.broadcastSound(room, 'tick');
      }
    }, 1000);

    room.phaseTimer = setTimeout(() => {
      if (room.phase === 'drawing') {
        this.endDrawingPhase(room, 'time');
      }
    }, drawTime * 1000);

    this.broadcastSound(room, 'turn-start');
    this.broadcastState(room);
  }

  private checkAllGuessed(room: InternalRoom): void {
    if (room.phase !== 'drawing') return;
    const guessers = this.getConnectedPlayers(room).filter((p) => p.id !== room.drawerId);
    if (guessers.length === 0) {
      this.endDrawingPhase(room, 'all-guessed');
      return;
    }
    const allGuessed = guessers.every((p) => p.hasGuessed);
    if (allGuessed) {
      this.endDrawingPhase(room, 'all-guessed');
    }
  }

  private endDrawingPhase(room: InternalRoom, reason: RevealInfo['reason']): void {
    this.clearTimers(room);
    this.clearDrawerGrace(room);

    const word = room.secretWord ?? '';
    const guesserScores: number[] = [];
    for (const p of room.players.values()) {
      if (p.id !== room.drawerId && p.hasGuessed) {
        guesserScores.push(p.guessScoreThisTurn);
      }
    }

    const drawer = room.drawerId ? room.players.get(room.drawerId) : undefined;
    const drawerPoints =
      reason === 'drawer-left'
        ? 0
        : calculateDrawerPoints(guesserScores, room.eligibleGuessersThisTurn);

    if (drawer) {
      drawer.roundScore = drawerPoints;
      drawer.score += drawerPoints;
    }

    const scoreSummary = room.playerOrder
      .map((id) => room.players.get(id))
      .filter((p): p is InternalPlayer => Boolean(p))
      .map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        delta: p.roundScore,
        total: p.score,
      }))
      .sort((a, b) => b.delta - a.delta || b.total - a.total);

    room.phase = 'reveal';
    room.phaseDuration = REVEAL_DURATION_S;
    room.phaseEndsAt = Date.now() + REVEAL_DURATION_S * 1000;
    room.revealInfo = {
      word,
      reason,
      scores: scoreSummary,
      drawerId: room.drawerId,
    };

    const reasonText =
      reason === 'all-guessed'
        ? `Everyone guessed it! The word was "${word}".`
        : reason === 'drawer-left'
          ? `Drawer disconnected. The word was "${word}".`
          : `Time's up! The word was "${word}".`;
    this.pushSystemMessage(room, reasonText);

    this.broadcastSound(room, 'turn-end');
    this.broadcastState(room);

    room.phaseTimer = setTimeout(() => {
      this.advanceTurn(room);
    }, REVEAL_DURATION_S * 1000);
  }

  private finishGame(room: InternalRoom): void {
    this.clearTimers(room);
    this.clearDrawerGrace(room);

    const sorted = room.playerOrder
      .map((id) => room.players.get(id))
      .filter((p): p is InternalPlayer => Boolean(p))
      .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);

    let lastScore = -1;
    let lastRank = 0;
    room.results = sorted.map((p, idx) => {
      const rank = p.score === lastScore ? lastRank : idx + 1;
      lastScore = p.score;
      lastRank = rank;
      return {
        playerId: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        score: p.score,
        rank,
      };
    });

    room.phase = 'results';
    room.drawerId = null;
    room.secretWord = null;
    room.wordChoices = [];
    room.phaseEndsAt = null;
    room.phaseDuration = 0;

    this.broadcastSound(room, 'game-over');
    this.broadcastState(room);
  }

  // ===== Drawing Events (authoritative: drawer ONLY during drawing phase) =====

  handleStrokeBatch(socket: TypedSocket, raw: unknown): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'drawing' || room.drawerId !== player.id) return;

    const batch = sanitizeStrokeBatch(raw);
    if (!batch) return;

    // Persist in stroke history for late joiners & undo
    const existing = room.canvasHistory.find(
      (a) => a.type === 'stroke' && a.id === batch.strokeId
    );
    if (existing && existing.type === 'stroke') {
      if (existing.points.length < 4000) {
        existing.points.push(...batch.points);
      }
    } else {
      room.canvasHistory.push({
        type: 'stroke',
        id: batch.strokeId,
        tool: batch.tool,
        color: batch.color,
        size: batch.size,
        points: [...batch.points],
      });
      if (room.canvasHistory.length > MAX_CANVAS_HISTORY) {
        room.canvasHistory.shift();
      }
    }

    room.lastActivityAt = Date.now();
    // Broadcast to everyone else in the room
    socket.to(room.code).emit('canvas:strokeBatch', batch);
  }

  handleFill(socket: TypedSocket, raw: unknown): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'drawing' || room.drawerId !== player.id) return;
    if (!raw || typeof raw !== 'object') return;
    const payload = raw as { color?: unknown; x?: unknown; y?: unknown };
    const pt = sanitizePoint({ x: payload.x, y: payload.y });
    if (!pt) return;
    const action = {
      type: 'fill' as const,
      id: this.generateId('fill'),
      color: sanitizeColor(payload.color, '#1B1B24'),
      x: Math.floor(pt.x),
      y: Math.floor(pt.y),
    };
    room.canvasHistory.push(action);
    if (room.canvasHistory.length > MAX_CANVAS_HISTORY) {
      room.canvasHistory.shift();
    }
    room.lastActivityAt = Date.now();
    socket.to(room.code).emit('canvas:fill', action);
  }

  handleUndo(socket: TypedSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'drawing' || room.drawerId !== player.id) return;
    if (room.canvasHistory.length === 0) return;

    room.canvasHistory.pop();
    room.lastActivityAt = Date.now();
    this.io.to(room.code).emit('canvas:sync', { history: [...room.canvasHistory] });
  }

  handleClear(socket: TypedSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'drawing' || room.drawerId !== player.id) return;

    const action = { type: 'clear' as const, id: this.generateId('clr') };
    room.canvasHistory.push(action);
    if (room.canvasHistory.length > MAX_CANVAS_HISTORY) {
      room.canvasHistory.shift();
    }
    room.lastActivityAt = Date.now();
    this.io.to(room.code).emit('canvas:clear', action);
  }

  // ===== Chat & Guessing =====

  handleChat(socket: TypedSocket, rawText: unknown): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;

    const text = sanitizeText(rawText, 120);
    if (!text) return { ok: false, error: 'Empty message.' };
    room.lastActivityAt = Date.now();

    // Outside active drawing: normal chat
    if (room.phase !== 'drawing' || !room.secretWord) {
      this.pushMessage(room, {
        id: this.generateId('m'),
        kind: 'chat',
        senderId: player.id,
        senderName: player.nickname,
        senderColor: player.avatar.color,
        text,
        timestamp: Date.now(),
      });
      return { ok: true };
    }

    // Drawer chat: prevent leaking the exact secret word!
    if (player.id === room.drawerId) {
      if (evaluateGuess(text, room.secretWord) === 'correct' ||
          text.toLowerCase().includes(room.secretWord.toLowerCase())) {
        socket.emit('toast:notify', { kind: 'warn', text: 'Shh! You cannot type the secret word.' });
        return { ok: false, error: 'Cannot reveal the secret word.' };
      }
      this.pushMessage(
        room,
        {
          id: this.generateId('m'),
          kind: 'guessed-only',
          senderId: player.id,
          senderName: player.nickname,
          senderColor: player.avatar.color,
          text,
          timestamp: Date.now(),
        },
        'guessed-and-drawer'
      );
      return { ok: true };
    }

    // Players who already guessed: chat ONLY with each other and the drawer
    if (player.hasGuessed) {
      this.pushMessage(
        room,
        {
          id: this.generateId('m'),
          kind: 'guessed-only',
          senderId: player.id,
          senderName: player.nickname,
          senderColor: player.avatar.color,
          text,
          timestamp: Date.now(),
        },
        'guessed-and-drawer'
      );
      return { ok: true };
    }

    // Evaluate guess!
    const result = evaluateGuess(text, room.secretWord);
    if (result === 'correct') {
      const timeLeft = room.phaseEndsAt
        ? Math.max(0, (room.phaseEndsAt - Date.now()) / 1000)
        : 0;
      const pts = calculateGuesserPoints(timeLeft, room.settings.drawTime);
      player.hasGuessed = true;
      player.guessScoreThisTurn = pts;
      player.roundScore = pts;
      player.score += pts;

      this.pushMessage(room, {
        id: this.generateId('m'),
        kind: 'correct',
        senderId: player.id,
        senderName: player.nickname,
        senderColor: player.avatar.color,
        text: `${player.nickname} guessed the word!`,
        points: pts,
        timestamp: Date.now(),
      });
      this.broadcastSound(room, 'correct');
      this.broadcastState(room);
      this.checkAllGuessed(room);
      return { ok: true };
    }

    if (result === 'close') {
      // Show "close!" ONLY to the player who guessed it
      this.pushMessage(
        room,
        {
          id: this.generateId('m'),
          kind: 'close',
          text: `"${text}" is close!`,
          timestamp: Date.now(),
        },
        undefined,
        socket.id
      );
      socket.emit('sound:event', { type: 'close' });
      return { ok: true };
    }

    // Wrong guess: show in public chat
    this.pushMessage(room, {
      id: this.generateId('m'),
      kind: 'guess',
      senderId: player.id,
      senderName: player.nickname,
      senderColor: player.avatar.color,
      text,
      timestamp: Date.now(),
    });
    return { ok: true };
  }

  // ===== Vote Kick =====

  handleVoteKick(socket: TypedSocket, targetId: unknown): SimpleResult {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (typeof targetId !== 'string') return { ok: false, error: 'Invalid player.' };
    if (targetId === player.id) return { ok: false, error: 'You cannot vote to kick yourself.' };

    const target = room.players.get(targetId);
    if (!target || !target.connected) return { ok: false, error: 'Player not found.' };

    const connected = this.getConnectedPlayers(room);
    if (connected.length < 3) {
      return { ok: false, error: 'Vote-kick requires at least 3 connected players.' };
    }

    let voters = room.voteKicks.get(targetId);
    if (!voters) {
      voters = new Set();
      room.voteKicks.set(targetId, voters);
    }

    if (voters.has(player.id)) {
      voters.delete(player.id);
      this.pushSystemMessage(room, `${player.nickname} withdrew their vote to kick ${target.nickname}.`);
    } else {
      voters.add(player.id);
      const activeCount = Array.from(voters).filter((id) => room.players.get(id)?.connected).length;
      const required = Math.floor(connected.length / 2) + 1;
      this.pushSystemMessage(
        room,
        `${player.nickname} voted to kick ${target.nickname} (${activeCount}/${required}).`
      );
      if (activeCount >= required) {
        const targetSocketId = target.socketId;
        if (targetSocketId) {
          this.io.to(targetSocketId).emit('player:kicked', {
            reason: 'You were vote-kicked by the room.',
          });
          const s = this.io.sockets.sockets.get(targetSocketId);
          s?.leave(room.code);
        }
        this.removePlayer(room.code, target.id, 'kicked');
        return { ok: true };
      }
    }

    this.broadcastState(room);
    return { ok: true };
  }

  private getContext(socket: TypedSocket): { room: InternalRoom; player: InternalPlayer } | null {
    const info = this.socketToPlayer.get(socket.id);
    if (!info) return null;
    const room = this.rooms.get(info.code);
    if (!room) return null;
    const player = room.players.get(info.playerId);
    if (!player) return null;
    return { room, player };
  }
}
