import { io, Socket } from 'socket.io-client';

const PLAYER_ID_KEY = 'hk_mahjong_player_id';
const PLAYER_NAME_KEY = 'hk_mahjong_player_name';

export function getOrCreatePlayerId(): string {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function getSavedPlayerName(): string {
  return localStorage.getItem(PLAYER_NAME_KEY) || '';
}

export function savePlayerName(name: string): void {
  localStorage.setItem(PLAYER_NAME_KEY, name);
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      autoConnect: true,
      reconnection: true,
    });
  }
  return socketInstance;
}
