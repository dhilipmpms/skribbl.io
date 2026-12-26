import assert from 'node:assert/strict';
import http from 'node:http';
import { Server } from 'socket.io';
import { io, type Socket } from 'socket.io-client';
import {
  DEFAULT_AVATAR,
  type ChatMessage,
  type ClientToServerEvents,
  type JoinResult,
  type RoomSnapshot,
  type ServerToClientEvents,
} from '@skribbl/shared';
import { RoomManager } from '../roomManager.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connect(url: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const s: TestSocket = io(url, { transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function waitForState(s: TestSocket, pred: (r: RoomSnapshot) => boolean, timeoutMs = 6000): Promise<RoomSnapshot> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out waiting for room:state')), timeoutMs);
    const handler = (snap: RoomSnapshot) => {
      if (pred(snap)) {
        clearTimeout(t);
        s.off('room:state', handler);
        resolve(snap);
      }
    };
    s.on('room:state', handler);
  });
}

function emitAck<T>(fn: (cb: (res: T) => void) => void): Promise<T> {
  return new Promise((resolve) => fn(resolve));
}

async function run() {
  const httpServer = http.createServer();
  const ioServer = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer);
  const rooms = new RoomManager(ioServer);

  ioServer.on('connection', (socket) => {
    socket.on('room:createPrivate', (p, cb) => cb(rooms.createPrivateRoom(socket, p.profile)));
    socket.on('room:joinByCode', (p, cb) => cb(rooms.joinByCode(socket, p.code, p.profile)));
    socket.on('room:reconnect', (p, cb) => cb(rooms.reconnect(socket, p.code, p.sessionToken)));
    socket.on('room:leave', (cb) => cb?.(rooms.leaveRoom(socket)));
    socket.on('room:updateSettings', (p, cb) => cb?.(rooms.updateSettings(socket, p.settings)));
    socket.on('game:start', (cb) => cb?.(rooms.startGame(socket)));
    socket.on('game:pickWord', (p, cb) => cb?.(rooms.pickWord(socket, p.wordIndex)));
    socket.on('canvas:strokeBatch', (p) => rooms.handleStrokeBatch(socket, p));
    socket.on('chat:send', (p, cb) => cb?.(rooms.handleChat(socket, p.text)));
    socket.on('player:voteKick', (p, cb) => cb?.(rooms.handleVoteKick(socket, p.targetId)));
    socket.on('disconnect', () => rooms.handleDisconnect(socket));
  });

  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const addr = httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  const URL = `http://127.0.0.1:${addr.port}`;

  const s1 = await connect(URL);
  const s2 = await connect(URL);
  const s3 = await connect(URL);

  try {
    const chats2: ChatMessage[] = [];
    const chats3: ChatMessage[] = [];
    let leakedDrawCount = 0;

    s2.on('chat:message', (m) => chats2.push(m));
    s3.on('chat:message', (m) => chats3.push(m));
    s3.on('canvas:strokeBatch', () => { leakedDrawCount++; });

    // 1. Create private room with 3 players & custom word
    const j1 = await emitAck<JoinResult>((cb) =>
      s1.emit('room:createPrivate', { profile: { nickname: 'Host', avatar: DEFAULT_AVATAR, language: 'en' } }, cb)
    );
    assert.ok(j1.ok);
    const code = j1.room.code;

    await emitAck((cb) =>
      s1.emit('room:updateSettings', { settings: { customWords: 'astronaut', customWordsOnly: true, hints: 2, drawTime: 30, rounds: 2 } }, cb)
    );

    const j2 = await emitAck<JoinResult>((cb) =>
      s2.emit('room:joinByCode', { code, profile: { nickname: 'P2', avatar: DEFAULT_AVATAR, language: 'en' } }, cb)
    );
    const j3 = await emitAck<JoinResult>((cb) =>
      s3.emit('room:joinByCode', { code, profile: { nickname: 'P3', avatar: DEFAULT_AVATAR, language: 'en' } }, cb)
    );
    assert.ok(j2.ok && j3.ok);

    // 2. Start game & verify word privacy during choosing
    const p1Choosing = waitForState(s1, (r) => r.phase === 'choosing');
    const p2Choosing = waitForState(s2, (r) => r.phase === 'choosing');
    await emitAck((cb) => s1.emit('game:start', cb));
    const [snap1c, snap2c] = await Promise.all([p1Choosing, p2Choosing]);
    assert.deepEqual(snap1c.wordChoices, ['astronaut']);
    assert.equal(snap2c.wordChoices, null);

    // 3. Pick word & verify non-drawer cannot draw
    const p2Draw = waitForState(s2, (r) => r.phase === 'drawing');
    await emitAck((cb) => s1.emit('game:pickWord', { wordIndex: 0 }, cb));
    const snap2d = await p2Draw;
    assert.equal(snap2d.wordDisplay, '_________');
    assert.ok(!JSON.stringify(snap2d).toLowerCase().includes('astronaut'), 'Secret word leaked to guesser!');

    // Non-drawer s2 tries to emit stroke -> server MUST reject silently
    s2.emit('canvas:strokeBatch', {
      strokeId: 'cheat',
      tool: 'brush',
      color: '#FF0000',
      size: 10,
      points: [{ x: 10, y: 10 }, { x: 20, y: 20 }],
      isStart: true,
      isEnd: true,
    });
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(leakedDrawCount, 0, 'Non-drawer stroke should be rejected!');

    // 4. Guessed-only chat isolation!
    await emitAck((cb) => s2.emit('chat:send', { text: '  ASTRONAUT ' }, cb));
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(chats2.some((m) => m.kind === 'correct'));

    // P2 sends a message after guessing -> ONLY P2 & drawer (Host) should receive it, NOT P3!
    chats3.length = 0;
    await emitAck((cb) => s2.emit('chat:send', { text: 'secret spoiler chat' }, cb));
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(!chats3.some((m) => m.text.includes('secret spoiler chat')), 'Guessed-only chat leaked to unguessed player!');

    // Drawer tries to type the secret word -> blocked!
    const drawerCheat = await emitAck<{ ok: boolean }>((cb) => s1.emit('chat:send', { text: 'it is astronaut' }, cb));
    assert.equal(drawerCheat.ok, false);

    // 5. Vote-kick (3 connected players -> requires 2 votes to kick P3)
    let p3Kicked = false;
    s3.on('player:kicked', () => { p3Kicked = true; });
    await emitAck((cb) => s1.emit('player:voteKick', { targetId: j3.playerId }, cb));
    assert.equal(p3Kicked, false, '1/2 votes should not kick yet');
    await emitAck((cb) => s2.emit('player:voteKick', { targetId: j3.playerId }, cb));
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(p3Kicked, true, '2/2 votes should kick P3');

    // 6. Clean disconnect -> immediate host transfer
    const p2NewHost = waitForState(s2, (r) => r.players.some((p) => p.id === j2.playerId && p.isHost));
    s1.disconnect();
    const afterHostDrop = await p2NewHost;
    assert.ok(afterHostDrop.players.find((p) => p.id === j2.playerId)?.isHost, 'Host should transfer immediately on disconnect');

    // 7. Reconnect s1 within 30s -> keeps exact playerId & seat
    const s1b = await connect(URL);
    const recon = await emitAck<JoinResult>((cb) =>
      s1b.emit('room:reconnect', { code, sessionToken: j1.sessionToken }, cb)
    );
    assert.ok(recon.ok, 'Host should reconnect cleanly within 30s');
    assert.equal(recon.playerId, j1.playerId);

    s1b.emit('room:leave');
    s2.emit('room:leave');
    s1b.disconnect();
    console.log('ALL 7 SECURITY & RELIABILITY INTEGRATION CHECKS PASSED!');
  } finally {
    s1.disconnect();
    s2.disconnect();
    s3.disconnect();
    ioServer.close();
    httpServer.close();
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
