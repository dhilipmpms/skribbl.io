import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AVATAR,
  type AvatarConfig,
  type ChatMessage,
  type ClientProfile,
  type DrawAction,
  type JoinResult,
  type LanguageCode,
  type RoomSettings,
  type RoomSnapshot,
} from '@skribbl/shared';
import { WifiOff } from 'lucide-react';
import {
  createSocket,
  loadProfile,
  loadSession,
  saveProfile,
  saveSession,
  type TypedClientSocket,
} from './socket';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { GameScreen } from './components/GameScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { randomAvatar } from './components/Avatar';
import { sounds } from './sounds';

interface Toast {
  id: number;
  kind: 'info' | 'warn' | 'error' | 'success';
  text: string;
}

export const App: React.FC = () => {
  const savedProfile = useRef(loadProfile<ClientProfile>());
  const [nickname, setNickname] = useState(savedProfile.current?.nickname ?? '');
  const [avatar, setAvatar] = useState<AvatarConfig>(
    savedProfile.current?.avatar ?? randomAvatar() ?? DEFAULT_AVATAR
  );
  const [language, setLanguage] = useState<LanguageCode>(savedProfile.current?.language ?? 'en');
  const [muted, setMuted] = useState(false);

  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase().slice(0, 8) : null;
  });

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [canvasHistory, setCanvasHistory] = useState<DrawAction[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const socketRef = useRef<TypedClientSocket | null>(null);
  const toastSeq = useRef(0);

  const pushToast = (kind: Toast['kind'], text: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  useEffect(() => {
    saveProfile<ClientProfile>({ nickname, avatar, language });
  }, [nickname, avatar, language]);

  useEffect(() => {
    sounds.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const saved = loadSession();
      if (saved) {
        socket.emit(
          'room:reconnect',
          { code: saved.code, sessionToken: saved.sessionToken },
          (res) => {
            if (res.ok) {
              setMyPlayerId(res.playerId);
              setRoom(res.room);
              setCanvasHistory(res.canvasHistory);
              setMessages(res.messages);
              saveSession({
                code: res.room.code,
                sessionToken: res.sessionToken,
                playerId: res.playerId,
              });
              pushToast('success', 'Reconnected to studio!');
            } else {
              saveSession(null);
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (snapshot) => {
      setRoom(snapshot);
    });

    socket.on('canvas:clear', () => {
      setCanvasHistory([]);
    });

    socket.on('player:kicked', ({ reason }) => {
      saveSession(null);
      setRoom(null);
      setMyPlayerId(null);
      setCanvasHistory([]);
      setMessages([]);
      pushToast('error', reason);
    });

    socket.on('room:closed', ({ reason }) => {
      saveSession(null);
      setRoom(null);
      setMyPlayerId(null);
      pushToast('warn', reason);
    });

    socket.on('chat:message', (msg) => {
      setMessages((prev) => [...prev.slice(-119), msg]);
    });

    socket.on('sound:event', ({ type }) => {
      sounds.play(type);
    });

    socket.on('toast:notify', ({ kind, text }) => {
      pushToast(kind, text);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const buildProfile = (): ClientProfile => ({
    nickname: nickname.trim() || `Artist${Math.floor(100 + Math.random() * 900)}`,
    avatar,
    language,
  });

  const handleJoinResponse = (res: JoinResult) => {
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      pushToast('error', res.error);
      return;
    }
    setError(null);
    setPendingInviteCode(null);
    setMyPlayerId(res.playerId);
    setRoom(res.room);
    setCanvasHistory(res.canvasHistory);
    setMessages(res.messages);
    saveSession({
      code: res.room.code,
      sessionToken: res.sessionToken,
      playerId: res.playerId,
    });
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handlePlayPublic = () => {
    if (!socketRef.current) return;
    setBusy(true);
    setError(null);
    socketRef.current.emit('room:joinPublic', { profile: buildProfile() }, (res) => {
      handleJoinResponse(res);
    });
  };

  const handleCreatePrivate = () => {
    if (!socketRef.current) return;
    setBusy(true);
    setError(null);
    socketRef.current.emit('room:createPrivate', { profile: buildProfile() }, (res) => {
      handleJoinResponse(res);
    });
  };

  const handleJoinCode = (code: string) => {
    if (!socketRef.current) return;
    setBusy(true);
    setError(null);
    socketRef.current.emit('room:joinByCode', { code, profile: buildProfile() }, (res) => {
      handleJoinResponse(res);
    });
  };

  const handleLeave = () => {
    socketRef.current?.emit('room:leave');
    saveSession(null);
    setRoom(null);
    setMyPlayerId(null);
    setCanvasHistory([]);
    setMessages([]);
    setError(null);
  };

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    socketRef.current?.emit('room:updateSettings', { settings: patch }, (res) => {
      if (res && !res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleStartGame = () => {
    socketRef.current?.emit('game:start', (res) => {
      if (res && !res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handlePickWord = (wordIndex: number) => {
    socketRef.current?.emit('game:pickWord', { wordIndex }, (res) => {
      if (res && !res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleSendChat = (text: string) => {
    socketRef.current?.emit('chat:send', { text }, (res) => {
      if (res && !res.ok && res.error) pushToast('warn', res.error);
    });
  };

  const handleVoteKick = (targetId: string) => {
    socketRef.current?.emit('player:voteKick', { targetId }, (res) => {
      if (res && !res.ok && res.error) pushToast('warn', res.error);
    });
  };

  const handleReturnToLobby = () => {
    socketRef.current?.emit('game:returnToLobby', (res) => {
      if (res && !res.ok && res.error) pushToast('error', res.error);
    });
  };

  let screen: React.ReactNode;
  if (!room || !myPlayerId) {
    screen = (
      <HomeScreen
        nickname={nickname}
        avatar={avatar}
        language={language}
        pendingInviteCode={pendingInviteCode}
        busy={busy || !connected}
        error={error}
        onNicknameChange={setNickname}
        onAvatarChange={setAvatar}
        onLanguageChange={setLanguage}
        onPlayPublic={handlePlayPublic}
        onCreatePrivate={handleCreatePrivate}
        onJoinCode={handleJoinCode}
        onClearInvite={() => setPendingInviteCode(null)}
      />
    );
  } else if (room.phase === 'lobby') {
    screen = (
      <LobbyScreen
        room={room}
        myPlayerId={myPlayerId}
        onUpdateSettings={handleUpdateSettings}
        onStartGame={handleStartGame}
        onLeave={handleLeave}
        onVoteKick={handleVoteKick}
      />
    );
  } else if (room.phase === 'results') {
    screen = (
      <ResultsScreen
        room={room}
        myPlayerId={myPlayerId}
        onReturnToLobby={handleReturnToLobby}
        onPlayAgain={handleStartGame}
        onLeave={handleLeave}
      />
    );
  } else {
    screen = (
      <GameScreen
        socket={socketRef.current}
        room={room}
        myPlayerId={myPlayerId}
        canvasHistory={canvasHistory}
        messages={messages}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onPickWord={handlePickWord}
        onSendChat={handleSendChat}
        onVoteKick={handleVoteKick}
        onLeave={handleLeave}
      />
    );
  }

  return (
    <>
      {!connected && (
        <div className="conn-banner" role="status">
          <WifiOff size={15} strokeWidth={2.6} />
          Connecting to studio server...
        </div>
      )}

      {screen}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
};
