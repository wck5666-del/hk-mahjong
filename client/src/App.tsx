import React, { useEffect, useRef, useState } from 'react';
import {
  ChatMessage,
  ClaimType,
  GameStateSnapshot,
  RoomSettings,
  TileCode,
} from '@shared/types';
import { GameTable } from './components/GameTable';
import { Lobby } from './components/Lobby';
import {
  getOrCreatePlayerId,
  getSavedPlayerName,
  getSocket,
  savePlayerName,
} from './socket';
import { soundFX } from './utils/sound';

export const App: React.FC = () => {
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [gameState, setGameState] = useState<GameStateSnapshot | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const prevBannerTsRef = useRef<number>(0);
  const prevDiscardIdRef = useRef<string | null>(null);

  const initialRoomCode = (() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  })();

  useEffect(() => {
    const socket = getSocket();

    const onGameState = (snapshot: GameStateSnapshot) => {
      setGameState(snapshot);
      setError(null);

      // Update URL with room code for easy sharing
      const url = new URL(window.location.href);
      if (url.searchParams.get('room') !== snapshot.roomCode) {
        url.searchParams.set('room', snapshot.roomCode);
        window.history.replaceState({}, '', url.toString());
      }

      // Play sound effects on meaningful state transitions
      if (snapshot.lastDiscard && snapshot.lastDiscard.tile.id !== prevDiscardIdRef.current) {
        prevDiscardIdRef.current = snapshot.lastDiscard.tile.id;
        soundFX.playTileClack();
      }
      if (
        snapshot.lastActionBanner &&
        snapshot.lastActionBanner.timestamp !== prevBannerTsRef.current
      ) {
        prevBannerTsRef.current = snapshot.lastActionBanner.timestamp;
        if (snapshot.phase === 'round_over' && snapshot.roundResult?.type === 'win') {
          soundFX.playWinFanfare();
        } else if (
          snapshot.lastActionBanner.zh.includes('碰') ||
          snapshot.lastActionBanner.zh.includes('上') ||
          snapshot.lastActionBanner.zh.includes('槓')
        ) {
          soundFX.playCallChime();
        }
      }
    };

    const onChatMessage = (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev.slice(-49), msg]);
    };

    const onChatHistory = (history: ChatMessage[]) => {
      setChatMessages(history);
    };

    socket.on('game:state', onGameState);
    socket.on('chat:message', onChatMessage);
    socket.on('chat:history', onChatHistory);

    return () => {
      socket.off('game:state', onGameState);
      socket.off('chat:message', onChatMessage);
      socket.off('chat:history', onChatHistory);
    };
  }, []);

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    savePlayerName(name);
  };

  const handleCreateRoom = () => {
    const name = playerName.trim();
    if (!name) return;
    savePlayerName(name);
    getSocket().emit(
      'room:create',
      { playerName: name, playerId: playerIdRef.current },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) setError(res.error ?? '建立房間失敗。');
      }
    );
  };

  const handleJoinRoom = (code: string) => {
    const name = playerName.trim();
    if (!name || !code.trim()) return;
    savePlayerName(name);
    getSocket().emit(
      'room:join',
      { roomCode: code.trim().toUpperCase(), playerName: name, playerId: playerIdRef.current },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) setError(res.error ?? '加入房間失敗。');
      }
    );
  };

  const handleLeaveRoom = () => {
    getSocket().emit('room:leave');
    setGameState(null);
    setChatMessages([]);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings>) => {
    getSocket().emit('room:updateSettings', partial, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleAddBot = (seat?: number) => {
    getSocket().emit('room:addBot', { seat }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleRemoveBot = (seat: number) => {
    getSocket().emit('room:removeBot', { seat }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleStartGame = () => {
    getSocket().emit('room:startGame', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleDiscard = (tileId: string) => {
    soundFX.playTileClack();
    getSocket().emit('game:discard', { tileId });
  };

  const handleClaim = (type: ClaimType, chowCombo?: [TileCode, TileCode]) => {
    getSocket().emit('game:claim', { type, chowCombo });
  };

  const handleSelfAction = (
    type: 'self_win' | 'kong_concealed' | 'kong_added',
    tileCode?: TileCode
  ) => {
    getSocket().emit('game:selfAction', { type, tileCode });
  };

  const handleNextRound = () => {
    getSocket().emit('game:nextRound');
  };

  const handleSendChat = (text: string) => {
    getSocket().emit('chat:send', { text });
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      soundFX.muted = !prev;
      return !prev;
    });
  };

  if (!gameState || gameState.phase === 'lobby') {
    return (
      <Lobby
        state={gameState}
        playerName={playerName}
        initialRoomCode={initialRoomCode}
        error={error}
        onPlayerNameChange={handleNameChange}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
        onUpdateSettings={handleUpdateSettings}
        onAddBot={handleAddBot}
        onRemoveBot={handleRemoveBot}
        onStartGame={handleStartGame}
      />
    );
  }

  return (
    <GameTable
      state={gameState}
      chatMessages={chatMessages}
      showLabels={showLabels}
      muted={muted}
      onToggleLabels={() => setShowLabels((v) => !v)}
      onToggleMute={handleToggleMute}
      onDiscard={handleDiscard}
      onClaim={handleClaim}
      onSelfAction={handleSelfAction}
      onNextRound={handleNextRound}
      onSendChat={handleSendChat}
      onLeaveRoom={handleLeaveRoom}
    />
  );
};
