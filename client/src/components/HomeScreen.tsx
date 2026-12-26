import React, { useState } from 'react';
import {
  LANGUAGES,
  type AvatarConfig,
  type LanguageCode,
} from '@skribbl/shared';
import { Palette, Play, Lock, ArrowRight, Globe, Hash, Sparkles } from 'lucide-react';
import { AvatarBuilder } from './Avatar';

interface HomeScreenProps {
  nickname: string;
  avatar: AvatarConfig;
  language: LanguageCode;
  pendingInviteCode: string | null;
  busy: boolean;
  error: string | null;
  onNicknameChange: (v: string) => void;
  onAvatarChange: (v: AvatarConfig) => void;
  onLanguageChange: (v: LanguageCode) => void;
  onPlayPublic: () => void;
  onCreatePrivate: () => void;
  onJoinCode: (code: string) => void;
  onClearInvite: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  nickname,
  avatar,
  language,
  pendingInviteCode,
  busy,
  error,
  onNicknameChange,
  onAvatarChange,
  onLanguageChange,
  onPlayPublic,
  onCreatePrivate,
  onJoinCode,
  onClearInvite,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState(pendingInviteCode ?? '');
  const [showCodeJoin, setShowCodeJoin] = useState(Boolean(pendingInviteCode));

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCodeInput.trim()) {
      onJoinCode(joinCodeInput.trim().toUpperCase());
    }
  };

  return (
    <div className="home-wrap">
      <header className="brand-header">
        <div className="brand-badge">
          <Palette size={28} strokeWidth={2.6} />
        </div>
        <div>
          <h1 className="brand-title">
            Skribbl<span>.io</span>
          </h1>
          <p className="brand-subtitle">Draw fast. Guess sharp. Live paper-and-ink studio.</p>
        </div>
      </header>

      <main className="studio-card home-card">
        {pendingInviteCode && (
          <div className="invite-banner">
            <div>
              <Sparkles size={16} strokeWidth={2.5} />
              <span>
                You were invited to room <strong className="mono">{pendingInviteCode}</strong>
              </span>
            </div>
            <div className="invite-banner-actions">
              <button
                type="button"
                className="btn-pill btn-mint btn-sm"
                disabled={busy}
                onClick={() => onJoinCode(pendingInviteCode)}
              >
                Join Room
                <ArrowRight size={14} strokeWidth={2.8} />
              </button>
              <button type="button" className="btn-ghost-sm" onClick={onClearInvite}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="home-top-fields">
          <label className="field-group field-nick">
            <span className="field-label">Your Nickname</span>
            <input
              type="text"
              className="studio-input"
              placeholder="Pick a fun studio name..."
              value={nickname}
              maxLength={20}
              onChange={(e) => onNicknameChange(e.target.value)}
              autoComplete="nickname"
            />
          </label>

          <label className="field-group field-lang">
            <span className="field-label">
              <Globe size={13} strokeWidth={2.6} /> Language
            </span>
            <select
              className="studio-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native} ({l.label})
                </option>
              ))}
            </select>
          </label>
        </div>

        <AvatarBuilder avatar={avatar} onChange={onAvatarChange} />

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="home-actions">
          <button
            type="button"
            className="btn-studio btn-mint btn-xl"
            disabled={busy}
            onClick={onPlayPublic}
          >
            <Play size={22} strokeWidth={2.8} fill="currentColor" />
            {busy ? 'Joining...' : 'Play'}
          </button>

          <button
            type="button"
            className="btn-studio btn-cobalt btn-xl"
            disabled={busy}
            onClick={onCreatePrivate}
          >
            <Lock size={20} strokeWidth={2.6} />
            Create Private Room
          </button>
        </div>

        <div className="join-code-section">
          {!showCodeJoin ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowCodeJoin(true)}
            >
              <Hash size={14} strokeWidth={2.6} /> Have a room code? Join directly
            </button>
          ) : (
            <form className="join-code-form" onSubmit={handleJoinSubmit}>
              <input
                type="text"
                className="studio-input mono code-input"
                placeholder="ROOM CODE"
                maxLength={8}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="btn-studio btn-marigold"
                disabled={busy || joinCodeInput.trim().length < 4}
              >
                Join
                <ArrowRight size={16} strokeWidth={2.8} />
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="home-footer">
        <div className="feature-pills">
          <span className="pill-tag">No accounts needed</span>
          <span className="pill-tag">Up to 20 players</span>
          <span className="pill-tag">Custom words &amp; modes</span>
          <span className="pill-tag">Touch &amp; mouse canvas</span>
        </div>
      </footer>
    </div>
  );
};
