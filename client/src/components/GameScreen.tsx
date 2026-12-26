import React, { useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  DrawAction,
  RoomSnapshot,
} from '@skribbl/shared';
import {
  CheckCircle2,
  Crown,
  LogOut,
  Pencil,
  Send,
  UserX,
  Volume2,
  VolumeX,
  WifiOff,
  Lock,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { CanvasBoard } from './CanvasBoard';
import { WordBlanks } from './WordBlanks';
import type { TypedClientSocket } from '../socket';

interface GameScreenProps {
  socket: TypedClientSocket | null;
  room: RoomSnapshot;
  myPlayerId: string;
  canvasHistory: DrawAction[];
  messages: ChatMessage[];
  muted: boolean;
  onToggleMute: () => void;
  onPickWord: (index: number) => void;
  onSendChat: (text: string) => void;
  onVoteKick: (targetId: string) => void;
  onLeave: () => void;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  socket,
  room,
  myPlayerId,
  canvasHistory,
  messages,
  muted,
  onToggleMute,
  onPickWord,
  onSendChat,
  onVoteKick,
  onLeave,
}) => {
  const [now, setNow] = useState(Date.now());
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const timeLeft = room.phaseEndsAt
    ? Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000))
    : 0;
  const timeProgress =
    room.phaseEndsAt && room.phaseDuration > 0
      ? Math.max(0, Math.min(100, ((room.phaseEndsAt - now) / (room.phaseDuration * 1000)) * 100))
      : 0;

  const isDrawer = room.drawerId === myPlayerId;
  const canDraw = room.phase === 'drawing' && isDrawer;
  const me = room.players.find((p) => p.id === myPlayerId);
  const drawer = room.players.find((p) => p.id === room.drawerId);
  const connectedCount = room.players.filter((p) => p.connected).length;
  const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);
  const inGuessedChannel = room.phase === 'drawing' && Boolean(me?.hasGuessed || isDrawer);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    onSendChat(text);
    setChatInput('');
  };

  let overlay: React.ReactNode = null;
  if (room.phase === 'choosing') {
    overlay = (
      <div className="canvas-overlay">
        {isDrawer && room.wordChoices ? (
          <>
            <p className="muted-tiny">Your turn to sketch!</p>
            <h2 className="overlay-title">Choose a word ({timeLeft}s)</h2>
            <div className="word-choices-row">
              {room.wordChoices.map((choice, idx) => (
                <button
                  key={choice}
                  type="button"
                  className="word-choice-btn"
                  onClick={() => onPickWord(idx)}
                >
                  {choice}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            {drawer && <Avatar avatar={drawer.avatar} size={86} title={drawer.nickname} />}
            <h2 className="overlay-title">
              {drawer ? `${drawer.nickname} is choosing a word...` : 'Picking next artist...'}
            </h2>
            <p className="muted-sm mono">{timeLeft}s remaining</p>
          </>
        )}
      </div>
    );
  } else if (room.phase === 'reveal' && room.revealInfo) {
    const info = room.revealInfo;
    overlay = (
      <div className="canvas-overlay">
        <p className="muted-tiny">
          {info.reason === 'all-guessed'
            ? 'Everyone guessed it!'
            : info.reason === 'drawer-left'
              ? 'Drawer disconnected'
              : "Time's up!"}
        </p>
        <div className="reveal-word-pill">{info.word}</div>
        <div className="reveal-scores-list">
          {info.scores.slice(0, 6).map((s) => (
            <div key={s.playerId} className="reveal-score-chip">
              <span>{s.nickname}</span>
              <span className="plus">+{s.delta}</span>
            </div>
          ))}
        </div>
        <p className="muted-sm">Next turn in {timeLeft}s...</p>
      </div>
    );
  }

  const statusBar = (
    <>
      <span>
        {room.phase === 'drawing' && drawer
          ? `${drawer.nickname} is drawing`
          : room.phase === 'choosing' && drawer
            ? `${drawer.nickname} is picking a word`
            : 'Round intermission'}
      </span>
      {me?.hasGuessed && room.phase === 'drawing' && (
        <span className="mini-tag guessed">
          <CheckCircle2 size={12} strokeWidth={2.8} /> Guessed!
        </span>
      )}
    </>
  );

  return (
    <div className="game-shell">
      {/* Top Bar */}
      <header className="game-topbar">
        <div className="topbar-left">
          <div className={`timer-ring ${room.phase === 'drawing' && timeLeft <= 10 ? 'urgent' : ''}`}>
            {timeLeft}
          </div>
          <div className="round-meta">
            <span className="muted-tiny">Room {room.code}</span>
            <strong>
              Round {room.round} / {room.totalRounds}
            </strong>
          </div>
        </div>

        <div className="topbar-center">
          <WordBlanks
            phase={room.phase}
            isDrawer={isDrawer}
            wordDisplay={room.wordDisplay}
            wordLengthHint={room.wordLengthHint}
            wordMode={room.settings.wordMode}
            drawerName={drawer?.nickname ?? 'Someone'}
          />
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="icon-toggle-btn"
            onClick={onToggleMute}
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? <VolumeX size={18} strokeWidth={2.4} /> : <Volume2 size={18} strokeWidth={2.4} />}
          </button>
          <button type="button" className="btn-pill btn-paper" onClick={onLeave}>
            <LogOut size={14} strokeWidth={2.6} />
            Leave
          </button>
        </div>
        <div className="topbar-progress-track" aria-hidden="true">
          <div
            className={`topbar-progress-fill ${room.phase === 'drawing' && timeLeft <= 10 ? 'urgent' : room.phase}`}
            style={{ width: `${timeProgress}%` }}
          />
        </div>
      </header>

      {/* Main 3-column game grid (stacks cleanly on mobile) */}
      <div className="game-grid">
        {/* Left: Scoreboard */}
        <aside className="studio-card scoreboard-card" aria-label="Scoreboard">
          <div className="scoreboard-head">
            <span className="muted-tiny">Players ({room.players.length})</span>
            <span className="muted-tiny mono">{room.settings.wordMode}</span>
          </div>
          {sortedPlayers.map((p, idx) => (
            <div
              key={p.id}
              className={[
                'score-row',
                p.id === myPlayerId ? 'is-me' : '',
                p.isDrawing ? 'is-drawing' : '',
                p.hasGuessed ? 'has-guessed' : '',
                !p.connected ? 'is-offline' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span className="score-rank">#{idx + 1}</span>
              <Avatar avatar={p.avatar} size={36} title={p.nickname} />
              <div className="score-info">
                <div className="score-name">
                  <span>{p.nickname}</span>
                  {p.isHost && <Crown size={12} color="#b45309" strokeWidth={2.6} />}
                </div>
                <div className="score-pts">
                  {p.score} pts
                  {p.roundScore > 0 && room.phase === 'reveal' && (
                    <span className="score-delta">+{p.roundScore}</span>
                  )}
                </div>
              </div>
              <div className="score-badges">
                {p.isDrawing && <Pencil size={15} className="drawing-pill-icon" strokeWidth={2.6} />}
                {p.hasGuessed && <CheckCircle2 size={16} className="guessed-pill-icon" strokeWidth={2.6} />}
                {!p.connected && <WifiOff size={14} color="#dc2626" strokeWidth={2.4} />}
                {p.id !== myPlayerId && connectedCount >= 3 && p.connected && (
                  <button
                    type="button"
                    className={`kick-btn ${p.votedToKick ? 'voted' : ''}`}
                    title={p.votedToKick ? 'Withdraw kick vote' : `Vote kick ${p.nickname}`}
                    onClick={() => onVoteKick(p.id)}
                  >
                    <UserX size={12} strokeWidth={2.5} />
                    {p.voteKickCount > 0 && <span>{p.voteKickCount}</span>}
                  </button>
                )}
              </div>
            </div>
          ))}
        </aside>

        {/* Centre: Synced Canvas */}
        <CanvasBoard
          socket={socket}
          canDraw={canDraw}
          initialHistory={canvasHistory}
          overlay={overlay}
          statusBar={statusBar}
        />

        {/* Right: Chat / Guess Box */}
        <section className="studio-card chat-card" aria-label="Chat and guesses">
          <div className="chat-head">
            <span>Chat &amp; Guesses</span>
            {inGuessedChannel && (
              <span className="guessed-channel-tag">
                <Lock size={10} strokeWidth={2.8} /> Guessed only
              </span>
            )}
          </div>
          <div className="chat-messages">
            {messages.map((m) => (
              <div key={m.id} className={`chat-msg ${m.kind}`}>
                {m.senderName && m.kind !== 'correct' && (
                  <span className="chat-sender" style={{ color: m.senderColor ?? '#1B1B24' }}>
                    {m.senderName}:
                  </span>
                )}
                <span>{m.text}</span>
                {m.kind === 'correct' && m.points !== undefined && (
                  <span className="mono"> (+{m.points})</span>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className="studio-input chat-input"
              placeholder={
                isDrawer && room.phase === 'drawing'
                  ? 'Chat with guessers...'
                  : inGuessedChannel
                    ? 'Private chat with guessers...'
                    : 'Type your guess here...'
              }
              maxLength={120}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="btn-studio btn-cobalt btn-sm" aria-label="Send message">
              <Send size={15} strokeWidth={2.6} />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
