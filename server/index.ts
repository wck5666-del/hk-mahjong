import cors from 'cors';
import express from 'express';
import http from 'http';
import path from 'path';
import { Server } from 'socket.io';
import { ClaimType, RoomSettings, TileCode } from '../shared/types';
import { Room, RoomManager } from './roomManager';

const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

function broadcastRoomState(room: Room): void {
  for (let s = 0; s < 4; s++) {
    const p = room.players[s];
    if (p && !p.isBot && p.socketId) {
      const snapshot = roomManager.buildSnapshotForSeat(room, s);
      io.to(p.socketId).emit('game:state', snapshot);
    }
  }
}

const roomManager = new RoomManager(broadcastRoomState);

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: { playerName: string; playerId: string },
      ack?: (res: { ok: boolean; roomCode?: string; error?: string }) => void
    ) => {
      const { room } = roomManager.createRoom(socket.id, payload.playerName, payload.playerId);
      socket.join(room.code);
      broadcastRoomState(room);
      ack?.({ ok: true, roomCode: room.code });
    }
  );

  socket.on(
    'room:join',
    (
      payload: { roomCode: string; playerName: string; playerId: string },
      ack?: (res: { ok: boolean; roomCode?: string; error?: string }) => void
    ) => {
      const res = roomManager.joinRoom(
        payload.roomCode,
        socket.id,
        payload.playerName,
        payload.playerId
      );
      if (res.error || !res.room) {
        ack?.({ ok: false, error: res.error ?? '加入房間失敗。' });
        return;
      }
      socket.join(res.room.code);
      socket.emit('chat:history', res.room.chat);
      broadcastRoomState(res.room);
      ack?.({ ok: true, roomCode: res.room.code });
    }
  );

  socket.on('room:leave', () => {
    const ctx = roomManager.getPlayerContext(socket.id);
    if (ctx) socket.leave(ctx.room.code);
    roomManager.leaveCurrentRoom(socket.id);
  });

  socket.on(
    'room:updateSettings',
    (settings: Partial<RoomSettings>, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const err = roomManager.updateSettings(socket.id, settings);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on(
    'room:addBot',
    (payload: { seat?: number }, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const err = roomManager.addBot(socket.id, payload?.seat);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on(
    'room:removeBot',
    (payload: { seat: number }, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const err = roomManager.removeBot(socket.id, payload.seat);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on('room:startGame', (ack?: (res: { ok: boolean; error?: string }) => void) => {
    const err = roomManager.startGame(socket.id);
    ack?.({ ok: !err, error: err ?? undefined });
  });

  socket.on(
    'game:discard',
    (payload: { tileId: string }, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const err = roomManager.discardTile(socket.id, payload.tileId);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on(
    'game:claim',
    (
      payload: { type: ClaimType; chowCombo?: [TileCode, TileCode] },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const err = roomManager.submitClaim(socket.id, payload);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on(
    'game:selfAction',
    (
      payload: { type: 'self_win' | 'kong_concealed' | 'kong_added'; tileCode?: TileCode },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const err = roomManager.submitSelfAction(socket.id, payload);
      ack?.({ ok: !err, error: err ?? undefined });
    }
  );

  socket.on('game:nextRound', (ack?: (res: { ok: boolean; error?: string }) => void) => {
    const err = roomManager.nextRound(socket.id);
    ack?.({ ok: !err, error: err ?? undefined });
  });

  socket.on('chat:send', (payload: { text: string }) => {
    const ctx = roomManager.getPlayerContext(socket.id);
    if (!ctx) return;
    const msg = roomManager.addChatMessage(socket.id, payload.text);
    if (msg) {
      io.to(ctx.room.code).emit('chat:message', msg);
    }
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket.id);
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', game: 'HK Mahjong' });
});

// Serve built client in production
const clientDist = path.resolve(process.cwd(), 'dist', 'client');
app.use(express.static(clientDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) {
      res.status(200).send('香港麻雀伺服器運行中，請啟動前端開發伺服器或建置前端。');
    }
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[HK Mahjong] Server listening on http://localhost:${PORT}`);
});
