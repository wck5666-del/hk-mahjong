import Peer, { DataConnection } from 'peerjs';
import { Room, RoomManager } from '../../server/roomManager';
import {
  ChatMessage,
  ClaimType,
  GameStateSnapshot,
  RoomSettings,
  TileCode,
} from '@shared/types';

type P2PClientMsg =
  | { type: 'room:join'; roomCode: string; playerName: string; playerId: string }
  | { type: 'room:leave' }
  | { type: 'game:discard'; tileId: string }
  | { type: 'game:claim'; claimType: ClaimType; chowCombo?: [TileCode, TileCode] }
  | {
      type: 'game:selfAction';
      actionType: 'self_win' | 'kong_concealed' | 'kong_added';
      tileCode?: TileCode;
    }
  | { type: 'game:nextRound' }
  | { type: 'chat:send'; text: string };

type P2PServerMsg =
  | { type: 'game:state'; snapshot: GameStateSnapshot }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'chat:history'; history: ChatMessage[] }
  | { type: 'error'; message: string };

const PEER_PREFIX = 'hkmj2026-';
const HOST_SOCKET_ID = 'local-host';

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

export interface TransportCallbacks {
  onState: (snapshot: GameStateSnapshot) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onChatHistory: (history: ChatMessage[]) => void;
  onError: (err: string) => void;
}

/**
 * Serverless WebRTC (PeerJS) P2P Transport for Hugging Face Static Space / GitHub Pages.
 * - Host runs the authoritative RoomManager directly in the browser.
 * - Friends connect directly to the Host via PeerJS using the 6-char room code.
 */
export class P2PTransport {
  private callbacks: TransportCallbacks;
  private peer: Peer | null = null;
  private role: 'none' | 'host' | 'guest' = 'none';

  // Host state
  private roomManager: RoomManager | null = null;
  private guestConns = new Map<string, DataConnection>(); // socketId -> DataConnection

  // Guest state
  private hostConn: DataConnection | null = null;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  private cleanup(): void {
    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.roomManager = null;
    this.role = 'none';
  }

  private broadcastAsHost(room: Room): void {
    if (!this.roomManager) return;
    for (let s = 0; s < 4; s++) {
      const p = room.players[s];
      if (!p || p.isBot || !p.socketId) continue;
      const snapshot = this.roomManager.buildSnapshotForSeat(room, s);
      if (p.socketId === HOST_SOCKET_ID) {
        this.callbacks.onState(snapshot);
      } else {
        const conn = this.guestConns.get(p.socketId);
        if (conn && conn.open) {
          const msg: P2PServerMsg = { type: 'game:state', snapshot };
          conn.send(msg);
        }
      }
    }
  }

  private broadcastChatAsHost(msg: ChatMessage): void {
    this.callbacks.onChatMessage(msg);
    const payload: P2PServerMsg = { type: 'chat:message', message: msg };
    for (const conn of this.guestConns.values()) {
      if (conn.open) conn.send(payload);
    }
  }

  createRoom(playerName: string, playerId: string): void {
    this.cleanup();
    this.role = 'host';

    this.roomManager = new RoomManager((room) => this.broadcastAsHost(room));
    const { room } = this.roomManager.createRoom(HOST_SOCKET_ID, playerName, playerId);
    this.broadcastAsHost(room);

    // Open PeerJS listener so friends can connect by room code
    const peerId = `${PEER_PREFIX}${room.code}`;
    const peer = new Peer(peerId, PEER_CONFIG);
    this.peer = peer;

    peer.on('connection', (conn) => {
      const guestSocketId = `guest-${conn.peer}-${Date.now().toString(36)}`;
      this.guestConns.set(guestSocketId, conn);

      conn.on('data', (raw) => {
        if (!this.roomManager) return;
        const data = raw as P2PClientMsg;

        if (data.type === 'room:join') {
          const res = this.roomManager.joinRoom(
            data.roomCode,
            guestSocketId,
            data.playerName,
            data.playerId
          );
          if (res.error || !res.room) {
            const errMsg: P2PServerMsg = {
              type: 'error',
              message: res.error ?? '加入房間失敗。',
            };
            conn.send(errMsg);
          } else {
            const histMsg: P2PServerMsg = { type: 'chat:history', history: res.room.chat };
            conn.send(histMsg);
            this.broadcastAsHost(res.room);
          }
        } else if (data.type === 'room:leave') {
          this.roomManager.leaveCurrentRoom(guestSocketId);
          this.guestConns.delete(guestSocketId);
        } else if (data.type === 'game:discard') {
          const err = this.roomManager.discardTile(guestSocketId, data.tileId);
          if (err) conn.send({ type: 'error', message: err } as P2PServerMsg);
        } else if (data.type === 'game:claim') {
          const err = this.roomManager.submitClaim(guestSocketId, {
            type: data.claimType,
            chowCombo: data.chowCombo,
          });
          if (err) conn.send({ type: 'error', message: err } as P2PServerMsg);
        } else if (data.type === 'game:selfAction') {
          const err = this.roomManager.submitSelfAction(guestSocketId, {
            type: data.actionType,
            tileCode: data.tileCode,
          });
          if (err) conn.send({ type: 'error', message: err } as P2PServerMsg);
        } else if (data.type === 'game:nextRound') {
          const err = this.roomManager.nextRound(guestSocketId);
          if (err) conn.send({ type: 'error', message: err } as P2PServerMsg);
        } else if (data.type === 'chat:send') {
          const msg = this.roomManager.addChatMessage(guestSocketId, data.text);
          if (msg) this.broadcastChatAsHost(msg);
        }
      });

      conn.on('close', () => {
        this.guestConns.delete(guestSocketId);
        this.roomManager?.handleDisconnect(guestSocketId);
      });
    });

    peer.on('error', (err) => {
      console.warn('[P2P Host]', err);
      // Do not block solo/AI play if PeerJS signaling momentarily fails
    });
  }

  joinRoom(roomCode: string, playerName: string, playerId: string): void {
    this.cleanup();
    this.role = 'guest';

    const code = roomCode.trim().toUpperCase();
    const targetPeerId = `${PEER_PREFIX}${code}`;
    const peer = new Peer(PEER_CONFIG);
    this.peer = peer;

    let connected = false;
    const timeout = setTimeout(() => {
      if (!connected) {
        this.callbacks.onError('連線逾時：找不到房主，請確認房號正確且房主頁面保持開啟。');
        this.cleanup();
      }
    }, 10000);

    peer.on('open', () => {
      const conn = peer.connect(targetPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        connected = true;
        clearTimeout(timeout);
        const joinMsg: P2PClientMsg = {
          type: 'room:join',
          roomCode: code,
          playerName,
          playerId,
        };
        conn.send(joinMsg);
      });

      conn.on('data', (raw) => {
        const msg = raw as P2PServerMsg;
        if (msg.type === 'game:state') {
          this.callbacks.onState(msg.snapshot);
        } else if (msg.type === 'chat:message') {
          this.callbacks.onChatMessage(msg.message);
        } else if (msg.type === 'chat:history') {
          this.callbacks.onChatHistory(msg.history);
        } else if (msg.type === 'error') {
          this.callbacks.onError(msg.message);
        }
      });

      conn.on('close', () => {
        if (connected) {
          this.callbacks.onError('與房主的連線已中斷。');
        }
      });

      conn.on('error', () => {
        clearTimeout(timeout);
        this.callbacks.onError('無法連線至房主，請檢查房號後重試。');
      });
    });

    peer.on('error', () => {
      clearTimeout(timeout);
      this.callbacks.onError('找不到此房間，請確認房號正確且房主仍在房間內。');
    });
  }

  leaveRoom(): void {
    if (this.role === 'host') {
      this.roomManager?.leaveCurrentRoom(HOST_SOCKET_ID);
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'room:leave' } as P2PClientMsg);
    }
    this.cleanup();
  }

  updateSettings(partial: Partial<RoomSettings>): void {
    if (this.role === 'host' && this.roomManager) {
      const err = this.roomManager.updateSettings(HOST_SOCKET_ID, partial);
      if (err) this.callbacks.onError(err);
    }
  }

  addBot(seat?: number): void {
    if (this.role === 'host' && this.roomManager) {
      const err = this.roomManager.addBot(HOST_SOCKET_ID, seat);
      if (err) this.callbacks.onError(err);
    }
  }

  removeBot(seat: number): void {
    if (this.role === 'host' && this.roomManager) {
      const err = this.roomManager.removeBot(HOST_SOCKET_ID, seat);
      if (err) this.callbacks.onError(err);
    }
  }

  startGame(): void {
    if (this.role === 'host' && this.roomManager) {
      const err = this.roomManager.startGame(HOST_SOCKET_ID);
      if (err) this.callbacks.onError(err);
    }
  }

  discard(tileId: string): void {
    if (this.role === 'host' && this.roomManager) {
      this.roomManager.discardTile(HOST_SOCKET_ID, tileId);
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'game:discard', tileId } as P2PClientMsg);
    }
  }

  claim(type: ClaimType, chowCombo?: [TileCode, TileCode]): void {
    if (this.role === 'host' && this.roomManager) {
      this.roomManager.submitClaim(HOST_SOCKET_ID, { type, chowCombo });
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'game:claim', claimType: type, chowCombo } as P2PClientMsg);
    }
  }

  selfAction(type: 'self_win' | 'kong_concealed' | 'kong_added', tileCode?: TileCode): void {
    if (this.role === 'host' && this.roomManager) {
      this.roomManager.submitSelfAction(HOST_SOCKET_ID, { type, tileCode });
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'game:selfAction', actionType: type, tileCode } as P2PClientMsg);
    }
  }

  nextRound(): void {
    if (this.role === 'host' && this.roomManager) {
      this.roomManager.nextRound(HOST_SOCKET_ID);
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'game:nextRound' } as P2PClientMsg);
    }
  }

  sendChat(text: string): void {
    if (this.role === 'host' && this.roomManager) {
      const msg = this.roomManager.addChatMessage(HOST_SOCKET_ID, text);
      if (msg) this.broadcastChatAsHost(msg);
    } else if (this.role === 'guest' && this.hostConn?.open) {
      this.hostConn.send({ type: 'chat:send', text } as P2PClientMsg);
    }
  }
}
