import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  Settings,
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

const MOBILE_MEDIA_QUERY = '(max-width: 768px)';
const MOBILE_MIN_BOTTOM_PX = 96;
const MOBILE_MIN_CANVAS_H_PX = 84;
const MOBILE_SHELL_PAD_PX = 4;
const MOBILE_GAP_PX = 4;

interface ViewportState {
  width: number;
  height: number;
  offsetTop: number;
  keyboardOpen: boolean;
}

function readViewport(): ViewportState {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, offsetTop: 0, keyboardOpen: false };
  }
  const vv = window.visualViewport;
  const width = vv ? vv.width : window.innerWidth;
  const height = vv ? vv.height : window.innerHeight;
  const offsetTop = vv ? vv.offsetTop : 0;
  const keyboardOpen = window.innerHeight - height > 120;
  return { width, height, offsetTop, keyboardOpen };
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_MEDIA_QUERY).matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewport, setViewport] = useState<ViewportState>(readViewport);
  const [topbarHeight, setTopbarHeight] = useState(48);
  const [mobileToolbarHeight, setMobileToolbarHeight] = useState(0);
  const [mobileInputHeight, setMobileInputHeight] = useState(48);

  const isMobile = useIsMobile();
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const topbarRef = useRef<HTMLElement | null>(null);
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileFormRef = useRef<HTMLFormElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const scrollChatToBottom = useCallback((smooth = false) => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    scrollChatToBottom(!isMobile);
  }, [messages.length, isMobile, scrollChatToBottom]);

  // Keep body locked without page scroll while GameScreen is mounted on mobile
  useEffect(() => {
    if (!isMobile) return;
    document.documentElement.classList.add('mobile-game-lock');
    document.body.classList.add('mobile-game-lock');
    return () => {
      document.documentElement.classList.remove('mobile-game-lock');
      document.body.classList.remove('mobile-game-lock');
    };
  }, [isMobile]);

  // Track visualViewport for soft-keyboard handling on mobile
  useEffect(() => {
    if (!isMobile) return;
    const sync = () => {
      setViewport(readViewport());
    };
    sync();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      vv?.removeEventListener('resize', sync);
      vv?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [isMobile]);

  // When soft keyboard opens or viewport height changes, keep latest messages visible
  useEffect(() => {
    if (!isMobile) return;
    const id = window.requestAnimationFrame(() => scrollChatToBottom(false));
    return () => window.cancelAnimationFrame(id);
  }, [isMobile, viewport.height, scrollChatToBottom]);

  // Measure topbar and pinned mobile input bar heights
  useLayoutEffect(() => {
    if (!isMobile) return;
    const measure = () => {
      if (topbarRef.current) {
        setTopbarHeight(Math.ceil(topbarRef.current.getBoundingClientRect().height));
      }
      if (mobileFormRef.current) {
        setMobileInputHeight(Math.ceil(mobileFormRef.current.getBoundingClientRect().height));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    if (topbarRef.current) ro.observe(topbarRef.current);
    if (mobileFormRef.current) ro.observe(mobileFormRef.current);
    return () => ro.disconnect();
  }, [isMobile]);

  // Close settings menu on resize back to desktop, outside click, or Escape
  useEffect(() => {
    if (!isMobile && settingsOpen) {
      setSettingsOpen(false);
    }
  }, [isMobile, settingsOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        settingsBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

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

  // Shrink bottom player/chat column down to MOBILE_MIN_BOTTOM_PX FIRST,
  // then shrink the 4:3 canvas proportionally if the visual viewport is still tight.
  let canvasFrameStyle: React.CSSProperties | undefined;
  let mobileShellStyle: React.CSSProperties | undefined;
  if (isMobile) {
    const availW = Math.max(120, viewport.width - MOBILE_SHELL_PAD_PX * 2);
    const idealCanvasH = (availW * 3) / 4;
    const effectiveToolbarH = canDraw ? mobileToolbarHeight + MOBILE_GAP_PX : 0;
    const fixedH =
      MOBILE_SHELL_PAD_PX * 2 +
      topbarHeight +
      MOBILE_GAP_PX +
      effectiveToolbarH +
      MOBILE_GAP_PX +
      MOBILE_MIN_BOTTOM_PX +
      MOBILE_GAP_PX +
      mobileInputHeight;
    const maxCanvasH = Math.max(MOBILE_MIN_CANVAS_H_PX, viewport.height - fixedH);
    const frameH = Math.min(idealCanvasH, maxCanvasH);
    const frameW = Math.min(availW, (frameH * 4) / 3);
    canvasFrameStyle = {
      width: `${Math.floor(frameW)}px`,
      height: `${Math.floor((frameW * 3) / 4)}px`,
      marginInline: 'auto',
    };
    mobileShellStyle = {
      height: `${viewport.height}px`,
      top: `${viewport.offsetTop}px`,
    };
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (text) {
      onSendChat(text);
      setChatInput('');
    }
    const input = chatInputRef.current;
    if (input && document.activeElement !== input) {
      input.focus({ preventScroll: true });
    }
  };

  const inputPlaceholder =
    isDrawer && room.phase === 'drawing'
      ? 'Chat with guessers...'
      : inGuessedChannel
        ? 'Private chat with guessers...'
        : 'Type your guess here...';

  const chatForm = (formClassName: string, ref?: React.RefObject<HTMLFormElement>) => (
    <form ref={ref} className={formClassName} onSubmit={handleSubmit}>
      <input
        ref={chatInputRef}
        type="text"
        className="studio-input chat-input"
        placeholder={inputPlaceholder}
        maxLength={120}
        value={chatInput}
        onChange={(e) => setChatInput(e.target.value)}
        onFocus={() => {
          if (isMobile) {
            window.setTimeout(() => scrollChatToBottom(false), 120);
          }
        }}
        autoComplete="off"
        enterKeyHint="send"
      />
      <button
        type="submit"
        className="btn-studio btn-cobalt btn-sm chat-send-btn"
        aria-label="Send message"
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
      >
        <Send size={16} strokeWidth={2.6} aria-hidden="true" />
      </button>
    </form>
  );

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
    <div
      className={`game-shell ${isMobile ? 'is-mobile' : ''} ${viewport.keyboardOpen ? 'keyboard-open' : ''}`}
      style={mobileShellStyle}
    >
      {/* Top Bar */}
      <header className="game-topbar" ref={topbarRef}>
        <div className="topbar-left">
          <div className={`timer-ring ${room.phase === 'drawing' && timeLeft <= 10 ? 'urgent' : ''}`}>
            {timeLeft}
          </div>
          <div className="round-meta">
            <span className="muted-tiny round-room-code">Room {room.code}</span>
            <strong className="round-label">
              {isMobile ? `Round ${room.round}/${room.totalRounds}` : `Round ${room.round} / ${room.totalRounds}`}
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

        {isMobile ? (
          <div className="topbar-right mobile-settings-wrap" ref={settingsWrapRef}>
            <button
              ref={settingsBtnRef}
              type="button"
              className={`icon-toggle-btn mobile-settings-btn ${settingsOpen ? 'active' : ''}`}
              onClick={() => setSettingsOpen((open) => !open)}
              aria-label="Game settings"
              aria-expanded={settingsOpen}
              aria-controls="mobile-settings-popover"
            >
              <Settings size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div id="mobile-settings-popover" className="mobile-settings-popover">
                <div className="settings-room-row">
                  <span className="muted-tiny">Room</span>
                  <strong className="mono">{room.code}</strong>
                </div>
                <button
                  type="button"
                  className="settings-action-btn"
                  onClick={() => {
                    onToggleMute();
                    setSettingsOpen(false);
                  }}
                >
                  {muted ? (
                    <>
                      <VolumeX size={18} strokeWidth={2.4} aria-hidden="true" />
                      Unmute sound
                    </>
                  ) : (
                    <>
                      <Volume2 size={18} strokeWidth={2.4} aria-hidden="true" />
                      Mute sound
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="settings-action-btn danger"
                  onClick={() => {
                    setSettingsOpen(false);
                    onLeave();
                  }}
                >
                  <LogOut size={18} strokeWidth={2.4} aria-hidden="true" />
                  Leave game
                </button>
              </div>
            )}
          </div>
        ) : (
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
        )}
        <div className="topbar-progress-track" aria-hidden="true">
          <div
            className={`topbar-progress-fill ${room.phase === 'drawing' && timeLeft <= 10 ? 'urgent' : room.phase}`}
            style={{ width: `${timeProgress}%` }}
          />
        </div>
      </header>

      {/* Main 3-column game grid (desktop) / canvas + 2-column split (mobile) */}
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
              <Avatar avatar={p.avatar} size={isMobile ? 26 : 36} title={p.nickname} />
              <div className="score-info">
                <div className="score-name">
                  <span>{p.nickname}</span>
                  {p.isHost && <Crown size={isMobile ? 10 : 12} color="#b45309" strokeWidth={2.6} />}
                </div>
                <div className="score-pts">
                  {p.score} pts
                  {p.roundScore > 0 && room.phase === 'reveal' && (
                    <span className="score-delta">+{p.roundScore}</span>
                  )}
                </div>
              </div>
              <div className="score-badges">
                {p.isDrawing && (
                  <Pencil
                    size={isMobile ? 13 : 15}
                    className="drawing-pill-icon"
                    strokeWidth={2.6}
                    aria-label="Drawing"
                  />
                )}
                {p.hasGuessed && (
                  <CheckCircle2
                    size={isMobile ? 13 : 16}
                    className="guessed-pill-icon"
                    strokeWidth={2.6}
                    aria-label="Guessed"
                  />
                )}
                {!p.connected && <WifiOff size={isMobile ? 12 : 14} color="#dc2626" strokeWidth={2.4} />}
                {!isMobile && p.id !== myPlayerId && connectedCount >= 3 && p.connected && (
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
          isMobile={isMobile}
          canvasFrameStyle={canvasFrameStyle}
          onToolbarHeightChange={setMobileToolbarHeight}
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
          <div className="chat-messages" ref={chatScrollRef}>
            {isMobile && inGuessedChannel && (
              <span className="guessed-channel-tag mobile-guessed-tag">
                <Lock size={10} strokeWidth={2.8} /> Guessed only
              </span>
            )}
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
          </div>
          {!isMobile && chatForm('chat-form')}
        </section>
      </div>

      {isMobile && chatForm('chat-form mobile-chat-form', mobileFormRef)}
    </div>
  );
};
