import React, { useState } from 'react';
import {
  LANGUAGES,
  SETTINGS_LIMITS,
  type RoomSettings,
  type RoomSnapshot,
  type WordMode,
} from '@skribbl/shared';
import {
  Crown,
  Copy,
  Check,
  Play,
  LogOut,
  Users,
  Clock,
  Layers,
  Lightbulb,
  SlidersHorizontal,
  WifiOff,
  Lock,
  Globe,
  UserX,
} from 'lucide-react';
import { Avatar } from './Avatar';

interface LobbyScreenProps {
  room: RoomSnapshot;
  myPlayerId: string;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onStartGame: () => void;
  onLeave: () => void;
  onVoteKick: (targetId: string) => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  myPlayerId,
  onUpdateSettings,
  onStartGame,
  onLeave,
  onVoteKick,
}) => {
  const [copied, setCopied] = useState(false);
  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const connectedCount = room.players.filter((p) => p.connected).length;
  const inviteUrl = `${window.location.origin}/?room=${room.code}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback prompt if clipboard unavailable
      window.prompt('Copy invite link:', inviteUrl);
    }
  };

  const wordModes: Array<{ value: WordMode; label: string; desc: string }> = [
    { value: 'normal', label: 'Normal', desc: 'Show underscores' },
    { value: 'hidden', label: 'Hidden length', desc: 'Show ???' },
    { value: 'two-words', label: 'Two words', desc: 'Double word prompts' },
  ];

  return (
    <div className="lobby-wrap">
      <header className="top-nav">
        <div className="top-nav-brand">
          <span className="brand-dot" />
          <strong>Skribbl.io</strong>
          <span className={`mode-badge ${room.isPublic ? 'public' : 'private'}`}>
            {room.isPublic ? <Globe size={12} strokeWidth={2.6} /> : <Lock size={12} strokeWidth={2.6} />}
            {room.isPublic ? 'Public' : 'Private'}
          </span>
        </div>
        <button type="button" className="btn-pill btn-paper" onClick={onLeave}>
          <LogOut size={15} strokeWidth={2.6} />
          Leave
        </button>
      </header>

      <div className="lobby-grid">
        {/* Left column: Players & Invite */}
        <section className="studio-card lobby-players-card">
          <div className="card-head">
            <div>
              <h2>
                <Users size={19} strokeWidth={2.6} />
                Studio Roster
              </h2>
              <p className="muted-sm">
                {connectedCount} / {room.settings.maxPlayers} artists ready
              </p>
            </div>
            <div className="room-code-chip mono" title="Room code">
              {room.code}
            </div>
          </div>

          <div className="invite-box">
            <div className="invite-box-text">
              <span className="muted-tiny">Invite Link</span>
              <span className="invite-url mono">{inviteUrl}</span>
            </div>
            <button type="button" className="btn-studio btn-marigold btn-sm" onClick={copyInvite}>
              {copied ? <Check size={15} strokeWidth={2.8} /> : <Copy size={15} strokeWidth={2.6} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>

          <ul className="player-lobby-list">
            {room.players.map((p) => (
              <li
                key={p.id}
                className={`player-lobby-item ${p.id === myPlayerId ? 'is-me' : ''} ${!p.connected ? 'is-offline' : ''}`}
              >
                <Avatar avatar={p.avatar} size={44} title={p.nickname} />
                <div className="player-lobby-meta">
                  <div className="player-name-row">
                    <strong>{p.nickname}</strong>
                    {p.id === myPlayerId && <span className="mini-tag me">You</span>}
                    {p.isHost && (
                      <span className="mini-tag host">
                        <Crown size={11} strokeWidth={2.6} /> Host
                      </span>
                    )}
                    {!p.connected && (
                      <span className="mini-tag offline">
                        <WifiOff size={11} strokeWidth={2.6} /> Reconnecting...
                      </span>
                    )}
                  </div>
                </div>
                {p.id !== myPlayerId && connectedCount >= 3 && p.connected && (
                  <button
                    type="button"
                    className={`kick-btn ${p.votedToKick ? 'voted' : ''}`}
                    title={p.votedToKick ? 'Withdraw kick vote' : `Vote to kick ${p.nickname}`}
                    onClick={() => onVoteKick(p.id)}
                  >
                    <UserX size={14} strokeWidth={2.5} />
                    {p.voteKickCount > 0 && <span>{p.voteKickCount}</span>}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Right column: Settings & Start */}
        <section className="studio-card lobby-settings-card">
          <div className="card-head">
            <h2>
              <SlidersHorizontal size={19} strokeWidth={2.6} />
              Room Settings
            </h2>
            {!isHost && <span className="pill-tag">Host controls</span>}
          </div>

          <div className="settings-grid">
            <label className="setting-row">
              <span className="setting-label">
                <Users size={15} /> Players
              </span>
              <div className="setting-control">
                <input
                  type="range"
                  min={SETTINGS_LIMITS.maxPlayers.min}
                  max={SETTINGS_LIMITS.maxPlayers.max}
                  value={room.settings.maxPlayers}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ maxPlayers: Number(e.target.value) })}
                />
                <span className="setting-value mono">{room.settings.maxPlayers}</span>
              </div>
            </label>

            <label className="setting-row">
              <span className="setting-label">
                <Layers size={15} /> Rounds
              </span>
              <div className="setting-control">
                <input
                  type="range"
                  min={SETTINGS_LIMITS.rounds.min}
                  max={SETTINGS_LIMITS.rounds.max}
                  value={room.settings.rounds}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ rounds: Number(e.target.value) })}
                />
                <span className="setting-value mono">{room.settings.rounds}</span>
              </div>
            </label>

            <label className="setting-row">
              <span className="setting-label">
                <Clock size={15} /> Draw time
              </span>
              <div className="setting-control">
                <input
                  type="range"
                  min={SETTINGS_LIMITS.drawTime.min}
                  max={SETTINGS_LIMITS.drawTime.max}
                  step={5}
                  value={room.settings.drawTime}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ drawTime: Number(e.target.value) })}
                />
                <span className="setting-value mono">{room.settings.drawTime}s</span>
              </div>
            </label>

            <label className="setting-row">
              <span className="setting-label">Choices / turn</span>
              <div className="setting-control">
                <select
                  className="studio-select compact"
                  value={room.settings.wordChoices}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ wordChoices: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n} {n === 1 ? 'word' : 'words'}</option>
                  ))}
                </select>
              </div>
            </label>

            <label className="setting-row">
              <span className="setting-label">
                <Lightbulb size={15} /> Hints
              </span>
              <div className="setting-control">
                <select
                  className="studio-select compact"
                  value={room.settings.hints}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ hints: Number(e.target.value) })}
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n === 0 ? 'No hints' : `${n} hint${n > 1 ? 's' : ''}`}</option>
                  ))}
                </select>
              </div>
            </label>

            <label className="setting-row">
              <span className="setting-label">
                <Globe size={15} /> Language
              </span>
              <div className="setting-control">
                <select
                  className="studio-select compact"
                  value={room.settings.language}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ language: e.target.value as RoomSettings['language'] })}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.native}</option>
                  ))}
                </select>
              </div>
            </label>
          </div>

          <div className="word-mode-section">
            <span className="field-label">Word Mode</span>
            <div className="segmented-3">
              {wordModes.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  disabled={!isHost}
                  className={`seg-btn ${room.settings.wordMode === m.value ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ wordMode: m.value })}
                >
                  <strong>{m.label}</strong>
                  <span>{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="custom-words-section">
            <div className="custom-words-head">
              <span className="field-label">
                Custom Words {room.customWordCount > 0 && `(${room.customWordCount})`}
              </span>
              <label className="toggle-chip">
                <input
                  type="checkbox"
                  checked={room.settings.customWordsOnly}
                  disabled={!isHost}
                  onChange={(e) => onUpdateSettings({ customWordsOnly: e.target.checked })}
                />
                <span>Custom only</span>
              </label>
            </div>
            <textarea
              className="studio-textarea"
              rows={3}
              placeholder={
                isHost
                  ? 'Comma or newline separated words (e.g. avocado toast, neon sign, ukulele)...'
                  : room.customWordCount > 0
                    ? `${room.customWordCount} custom words added by host (hidden until drawn)`
                    : 'No custom words added'
              }
              value={isHost ? room.settings.customWords : ''}
              disabled={!isHost}
              onChange={(e) => onUpdateSettings({ customWords: e.target.value })}
            />
          </div>

          <div className="lobby-start-bar">
            {isHost ? (
              <>
                <button
                  type="button"
                  className="btn-studio btn-mint btn-xl start-btn"
                  disabled={connectedCount < 2}
                  onClick={onStartGame}
                >
                  <Play size={22} strokeWidth={2.8} fill="currentColor" />
                  Start Game
                </button>
                {connectedCount < 2 && (
                  <p className="muted-sm center-text">
                    Share the invite link so at least 2 players can join!
                  </p>
                )}
              </>
            ) : (
              <div className="waiting-host-box">
                <span className="pulse-dot" />
                Waiting for the host to start the game...
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
