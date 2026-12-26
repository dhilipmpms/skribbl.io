import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@skribbl/shared';
import { RoomManager } from './roomManager.js';
import { SocketRateLimiter, sanitizeProfile } from './validation.js';

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? '*';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN.split(','), credentials: true }));
app.use(express.json({ limit: '32kb' }));

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN.split(','),
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 256 * 1024, // 256 KB safety cap
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

const rooms = new RoomManager(io);
const limiter = new SocketRateLimiter();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: rooms.getRoomCount(),
    players: rooms.getPlayerCount(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

// Serve built client in production
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on('room:createPrivate', (payload, cb) => {
    if (typeof cb !== 'function') return;
    if (!limiter.allow(socket.id, 'roomJoin', 6, 10_000)) {
      cb({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const profile = sanitizeProfile(payload?.profile);
    if (!profile) {
      cb({ ok: false, error: 'Invalid player profile.' });
      return;
    }
    cb(rooms.createPrivateRoom(socket, profile));
  });

  socket.on('room:joinPublic', (payload, cb) => {
    if (typeof cb !== 'function') return;
    if (!limiter.allow(socket.id, 'roomJoin', 6, 10_000)) {
      cb({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const profile = sanitizeProfile(payload?.profile);
    if (!profile) {
      cb({ ok: false, error: 'Invalid player profile.' });
      return;
    }
    cb(rooms.joinPublicRoom(socket, profile));
  });

  socket.on('room:joinByCode', (payload, cb) => {
    if (typeof cb !== 'function') return;
    if (!limiter.allow(socket.id, 'roomJoin', 8, 10_000)) {
      cb({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const profile = sanitizeProfile(payload?.profile);
    if (!profile) {
      cb({ ok: false, error: 'Invalid player profile.' });
      return;
    }
    cb(rooms.joinByCode(socket, payload?.code, profile));
  });

  socket.on('room:reconnect', (payload, cb) => {
    if (typeof cb !== 'function') return;
    if (!limiter.allow(socket.id, 'reconnect', 8, 10_000)) {
      cb({ ok: false, error: 'Too many reconnect attempts.' });
      return;
    }
    cb(rooms.reconnect(socket, payload?.code, payload?.sessionToken));
  });

  socket.on('room:leave', (cb) => {
    const res = rooms.leaveRoom(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:updateSettings', (payload, cb) => {
    if (!limiter.allow(socket.id, 'settings', 20, 5_000)) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Updating too fast.' });
      return;
    }
    const res = rooms.updateSettings(socket, payload?.settings);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:start', (cb) => {
    if (!limiter.allow(socket.id, 'start', 4, 5_000)) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Please wait.' });
      return;
    }
    const res = rooms.startGame(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:pickWord', (payload, cb) => {
    if (!limiter.allow(socket.id, 'pickWord', 6, 5_000)) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Please wait.' });
      return;
    }
    const res = rooms.pickWord(socket, payload?.wordIndex);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:returnToLobby', (cb) => {
    const res = rooms.returnToLobby(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('canvas:strokeBatch', (payload) => {
    // Allow generous batch rate (30ms batches ~ 33/s -> allow 60/s burst)
    if (!limiter.allow(socket.id, 'stroke', 70, 1_000)) return;
    rooms.handleStrokeBatch(socket, payload);
  });

  socket.on('canvas:fill', (payload) => {
    if (!limiter.allow(socket.id, 'fill', 12, 2_000)) return;
    rooms.handleFill(socket, payload);
  });

  socket.on('canvas:undo', () => {
    if (!limiter.allow(socket.id, 'undo', 15, 2_000)) return;
    rooms.handleUndo(socket);
  });

  socket.on('canvas:clear', () => {
    if (!limiter.allow(socket.id, 'clear', 6, 3_000)) return;
    rooms.handleClear(socket);
  });

  socket.on('chat:send', (payload, cb) => {
    if (!limiter.allow(socket.id, 'chat', 5, 2_000)) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Slow down a bit!' });
      return;
    }
    const res = rooms.handleChat(socket, payload?.text);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('player:voteKick', (payload, cb) => {
    if (!limiter.allow(socket.id, 'voteKick', 6, 5_000)) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Too many votes.' });
      return;
    }
    const res = rooms.handleVoteKick(socket, payload?.targetId);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('disconnect', () => {
    limiter.clearSocket(socket.id);
    rooms.handleDisconnect(socket);
  });
});

server.listen(PORT, () => {
  console.log(`Skribbl.io studio server listening on http://localhost:${PORT}`);
});
