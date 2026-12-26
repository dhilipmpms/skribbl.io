# Skribbl.io — Real-Time Drawing & Guessing Studio

An original multiplayer drawing-and-guessing web game built with **React + TypeScript + Vite**, **Node.js + Express + Socket.IO**, and **HTML5 Canvas**. Designed with a tactile **Paper & Ink Art Studio** aesthetic, custom geometric critter avatars, and original multilingual word banks.

No database, no accounts, in-memory authoritative rooms.

---

## Features

- **Original Visuals & Avatars**: Warm dot-grid drafting-paper theme, ink-outline cards, and customizable SVG critter avatars (6 shapes, 10 colors, 8 eyes, 8 mouths, 9 hats/accessories, 6 facial details, plus one-click randomizer).
- **4 Screens**:
  1. **Home** — Nickname, avatar builder, language selector (`English`, `Español`, `Français`, `Deutsch`), **Play** (public matchmaking), **Create Private Room**, and direct room-code join (supports `?room=CODE` invite links).
  2. **Lobby** — Live player roster, copyable invite link, host-only settings panel, and Start button.
  3. **Game** — Top bar (timer + animated progress bar, round, word blanks), scoreboard left, synced canvas centre, chat/guess panel right. Automatically collapses into a single-column mobile layout (`canvas` → `chat` → `scoreboard`).
  4. **Results** — Top-3 Studio Podium with confetti, full standings table, **Return to Lobby**, and **Play Again**.
- **Configurable Room Settings**:
  - Players: `2–20`
  - Rounds: `2–10`
  - Draw time: `30–180s`
  - Word choices per turn: `1–5`
  - Hints: `0–5`
  - Word mode: `Normal`, `Hidden length` (`???` without leaking letter count), `Two words`
  - Custom words (comma/newline separated) with **Custom only** toggle
- **Synced HTML5 Canvas**:
  - Fixed logical resolution (`960 × 600`) scaled crisply to any screen
  - Brush, eraser, scanline **flood fill**, 22-color studio palette, 4 brush sizes, undo (even undoing a clear!), and clear
  - Unified mouse & touch support via Pointer Events (`touch-action: none`)
  - Stroke points batched roughly every `30 ms`
  - Authoritative server stroke history for late joiners, reconnects, and undo replay
- **Authoritative Rules, Security & Reliability**:
  - State machine: `lobby → choosing (15s, auto-pick) → drawing → reveal (5s) → next turn → results`
  - Secret word and word choices are **never** sent to guessers before reveal
  - Drawing events accepted **only** from the active drawer during `drawing`
  - Case- and whitespace-insensitive guess matching (plus accent-lenient matching)
  - 1-letter-off guesses show `"close!"` **only** to that player
  - Guessed-only chat channel isolates players who have already guessed (plus the drawer)
  - Drawer cannot type the secret word in chat
  - Scoring:
    - Guesser: `100 + round(400 * timeLeft / drawTime)`
    - Drawer: `round(avgGuesserPoints * fractionWhoGuessed)`
  - Hint letters reveal evenly across draw time, never exceeding half the word
  - Per-socket input validation & sliding-window rate limiting
  - Instant host transfer on disconnect, 30s reconnect window via `sessionStorage` token, drawer disconnect grace timer, automatic game end when fewer than 2 players remain, and majority **vote-kick** (3+ connected players)
- **Web Audio Sound Effects**: Original synthesized sounds (no external audio assets) with top-bar mute toggle.

---

## Project Structure

```text
├── shared/     # Shared TypeScript socket event contracts, constants, and pure game logic
├── server/     # Express + Socket.IO authoritative room server, word lists, validation, tests
├── client/     # React + Vite + TypeScript frontend & HTML5 Canvas
├── Dockerfile  # Multi-stage single-container production build
└── package.json
```

---

## Local Development

**Prerequisites:** Node.js 20+ (tested on Node 22) and npm.

```bash
# Install workspace dependencies
npm install

# Run shared build + server (port 3001) + Vite client (port 5173 with proxy)
npm run dev
```

Open `http://localhost:5173` in two browser tabs to play locally.

### Production Build & Run

```bash
npm run build
npm start
```

The Node server serves both Socket.IO and the built Vite SPA on `http://localhost:3001` (configurable via `PORT`).

---

## Testing

```bash
# Unit tests: scoring, guess matching, hints, word modes, custom words, validation, rate limiter
npm test

# End-to-end Socket.IO security & reliability checks (spawns ephemeral server)
./node_modules/.bin/tsx server/src/__tests__/integration.check.ts
```

Health check endpoint: `GET /api/health` returns `{ ok, rooms, players, uptimeSeconds }`.

---

## Deployment

Because room state lives in memory and relies on persistent WebSocket connections, deploy as a **single Node.js service** (avoid serverless functions or multi-replica scaling without sticky sessions + Redis adapter).

### Option 1: Docker

```bash
docker build -t skribbl-studio .
docker run -p 3001:3001 -e PORT=3001 skribbl-studio
```

### Option 2: Render / Railway / Fly.io

1. Push this repository to GitHub.
2. Create a new **Web Service** pointing at the repo (or Dockerfile).
3. Configure:
   - **Build command:** `npm ci && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/api/health`
   - **Environment variables:**
     - `PORT` (provided automatically by most hosts, defaults to `3001`)
     - `CLIENT_ORIGIN` (optional, e.g. `https://yourdomain.com` if hosting the client separately)
4. Keep the service scaled to **1 instance** while using in-memory room state.

---

## Keyboard Shortcuts (While Drawing)

- `B` — Brush
- `E` — Eraser
- `G` — Flood fill
- `Ctrl / Cmd + Z` — Undo

