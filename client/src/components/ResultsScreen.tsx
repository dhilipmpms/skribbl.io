import React from 'react';
import type { RoomSnapshot } from '@skribbl/shared';
import { Trophy, RotateCcw, LogOut, Play } from 'lucide-react';
import { Avatar } from './Avatar';

interface ResultsScreenProps {
  room: RoomSnapshot;
  myPlayerId: string;
  onReturnToLobby: () => void;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  room,
  myPlayerId,
  onReturnToLobby,
  onPlayAgain,
  onLeave,
}) => {
  const results = room.results ?? [];
  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);

  const first = results[0] ?? null;
  const second = results[1] ?? null;
  const third = results[2] ?? null;

  return (
    <div className="results-wrap">
      <header className="top-nav">
        <div className="top-nav-brand">
          <span className="brand-dot" />
          <strong>Skribbl.io</strong>
        </div>
        <button type="button" className="btn-pill btn-paper" onClick={onLeave}>
          <LogOut size={15} strokeWidth={2.6} />
          Leave
        </button>
      </header>

      <main className="studio-card results-card">
        <div className="confetti-strip" aria-hidden="true">
          <span className="conf c1" />
          <span className="conf c2" />
          <span className="conf c3" />
          <span className="conf c4" />
          <span className="conf c5" />
          <span className="conf c6" />
        </div>
        <h1 className="results-title">
          <Trophy size={32} color="#d97706" strokeWidth={2.6} />
          Studio Podium
        </h1>

        <div className="podium-stage">
          {/* 2nd Place */}
          <div className="podium-slot">
            {second ? (
              <>
                <Avatar avatar={second.avatar} size={66} title={second.nickname} />
                <div className="podium-name">{second.nickname}</div>
                <div className="podium-score">{second.score} pts</div>
                <div className="podium-block rank-2">2</div>
              </>
            ) : (
              <div className="podium-block rank-2" style={{ opacity: 0.35 }}>2</div>
            )}
          </div>

          {/* 1st Place */}
          <div className="podium-slot">
            {first && (
              <>
                <Avatar avatar={first.avatar} size={84} title={first.nickname} />
                <div className="podium-name">{first.nickname}</div>
                <div className="podium-score">{first.score} pts</div>
                <div className="podium-block rank-1">1</div>
              </>
            )}
          </div>

          {/* 3rd Place */}
          <div className="podium-slot">
            {third ? (
              <>
                <Avatar avatar={third.avatar} size={58} title={third.nickname} />
                <div className="podium-name">{third.nickname}</div>
                <div className="podium-score">{third.score} pts</div>
                <div className="podium-block rank-3">3</div>
              </>
            ) : (
              <div className="podium-block rank-3" style={{ opacity: 0.35 }}>3</div>
            )}
          </div>
        </div>

        <div className="standings-table">
          {results.map((r) => (
            <div key={r.playerId} className="standing-row">
              <span className="standing-rank">#{r.rank}</span>
              <Avatar avatar={r.avatar} size={36} title={r.nickname} />
              <span>{r.nickname}</span>
              <span className="standing-score">{r.score} pts</span>
            </div>
          ))}
        </div>

        <div className="results-actions">
          <button type="button" className="btn-studio btn-cobalt btn-xl" onClick={onReturnToLobby}>
            <RotateCcw size={18} strokeWidth={2.6} />
            Return to Lobby
          </button>
          {isHost && room.players.filter((p) => p.connected).length >= 2 && (
            <button type="button" className="btn-studio btn-mint btn-xl" onClick={onPlayAgain}>
              <Play size={18} strokeWidth={2.8} fill="currentColor" />
              Play Again
            </button>
          )}
        </div>
      </main>
    </div>
  );
};
