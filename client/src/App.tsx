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
import { P2PTransport } from './p2pTransport';
import {
  getOrCreatePlayerId,
  getSavedPlayerName,
  getSocket,
  savePlayerName,
} from './socket';
import { soundFX } from './utils/sound';

const IS_STATIC_P2P = import.meta.env.VITE_STATIC_P2P === 'true';

export const App: React.FC = () => {
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [gameState, setGameState] = useState<GameStateSnapshot | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const p2pRef = useRef<P2PTransport | null>(null);
  const prevBannerTsRef = useRef<number>(0);
  const prevDiscardIdRef = useRef<string | null>(null);

  const initialRoomCode = (() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  })();

  useEffect(() => {
    const handleGameState = (snapshot: GameStateSnapshot) => {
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

    const handleChatMessage = (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev.slice(-49), msg]);
    };

    const handleChatHistory = (history: ChatMessage[]) => {
      setChatMessages(history);
    };

    if (IS_STATIC_P2P) {
      const transport = new P2PTransport({
        onState: handleGameState,
        onChatMessage: handleChatMessage,
        onChatHistory: handleChatHistory,
        onError: (errMsg) => setError(errMsg),
      });
      p2pRef.current = transport;
      return () => {
        transport.leaveRoom();
        p2pRef.current = null;
      };
    }

    const socket = getSocket();
    socket.on('game:state', handleGameState);
    socket.on('chat:message', handleChatMessage);
    socket.on('chat:history', handleChatHistory);

    return () => {
      socket.off('game:state', handleGameState);
      socket.off('chat:message', handleChatMessage);
      socket.off('chat:history', handleChatHistory);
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
    setError(null);
    if (IS_STATIC_P2P) {
      p2pRef.current?.createRoom(name, playerIdRef.current);
      return;
    }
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
    setError(null);
    if (IS_STATIC_P2P) {
      p2pRef.current?.joinRoom(code.trim().toUpperCase(), name, playerIdRef.current);
      return;
    }
    getSocket().emit(
      'room:join',
      { roomCode: code.trim().toUpperCase(), playerName: name, playerId: playerIdRef.current },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) setError(res.error ?? '加入房間失敗。');
      }
    );
  };

  const handleLeaveRoom = () => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.leaveRoom();
    } else {
      getSocket().emit('room:leave');
    }
    setGameState(null);
    setChatMessages([]);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings>) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.updateSettings(partial);
      return;
    }
    getSocket().emit('room:updateSettings', partial, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleAddBot = (seat?: number) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.addBot(seat);
      return;
    }
    getSocket().emit('room:addBot', { seat }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleRemoveBot = (seat: number) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.removeBot(seat);
      return;
    }
    getSocket().emit('room:removeBot', { seat }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleStartGame = () => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.startGame();
      return;
    }
    getSocket().emit('room:startGame', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleDiscard = (tileId: string) => {
    soundFX.playTileClack();
    if (IS_STATIC_P2P) {
      p2pRef.current?.discard(tileId);
      return;
    }
    getSocket().emit('game:discard', { tileId });
  };

  const handleClaim = (type: ClaimType, chowCombo?: [TileCode, TileCode]) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.claim(type, chowCombo);
      return;
    }
    getSocket().emit('game:claim', { type, chowCombo });
  };

  const handleSelfAction = (
    type: 'self_win' | 'kong_concealed' | 'kong_added',
    tileCode?: TileCode
  ) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.selfAction(type, tileCode);
      return;
    }
    getSocket().emit('game:selfAction', { type, tileCode });
  };

  const handleNextRound = () => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.nextRound();
      return;
    }
    getSocket().emit('game:nextRound');
  };

  const handleSendChat = (text: string) => {
    if (IS_STATIC_P2P) {
      p2pRef.current?.sendChat(text);
      return;
    }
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
