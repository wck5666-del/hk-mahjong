import {
  calculatePointDeltas,
  getClaimOptionsForPlayer,
  getSelfActionsForPlayer,
} from '../shared/engine';
import { evaluateWinningHand } from '../shared/scoring';
import { createDeck, isFlower, shuffleDeck, sortTiles, WINDS } from '../shared/tiles';
import {
  ChatMessage,
  ClaimOption,
  ClaimType,
  GamePhase,
  GameStateSnapshot,
  LastDiscardInfo,
  Meld,
  PlayerPublicState,
  RoomSettings,
  RoundResult,
  Tile,
  TileCode,
  Wind,
} from '../shared/types';
import { chooseBotClaim, chooseBotDiscard } from './bot';

const BOT_NAMES = ['雀神阿強', '九龍阿珍', '旺角阿明', '銅鑼灣阿May', '尖沙咀阿豪'];

interface PlayerSeat {
  seat: number;
  id: string;
  socketId: string | null;
  name: string;
  isBot: boolean;
  isConnected: boolean;
  points: number;
  hand: Tile[];
  melds: Meld[];
  flowers: Tile[];
  discards: Tile[];
}

interface PendingClaimDecision {
  type: ClaimType;
  chowCombo?: [TileCode, TileCode];
}

export interface Room {
  code: string;
  hostId: string;
  phase: GamePhase;
  settings: RoomSettings;
  prevalentWindIndex: number; // 0..3
  roundNumber: number;
  dealerSeat: number;
  currentTurnSeat: number;
  wall: Tile[];
  players: (PlayerSeat | null)[];
  lastDiscard: LastDiscardInfo | null;
  lastDrawnTile: Tile | null;
  lastDrawWasKongReplacement: boolean;
  isFirstTurnDealer: boolean;
  pendingRobbingKong: {
    kongSeat: number;
    tile: Tile;
  } | null;
  claimOptionsBySeat: Map<number, ClaimOption[]>;
  claimDecisions: Map<number, PendingClaimDecision>;
  lastActionBanner: GameStateSnapshot['lastActionBanner'];
  roundResult: RoundResult | null;
  chat: ChatMessage[];
  botTimers: ReturnType<typeof setTimeout>[];
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnDeadline: number | null;
}

export type StateBroadcastFn = (room: Room) => void;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private onBroadcast: StateBroadcastFn;

  constructor(onBroadcast: StateBroadcastFn) {
    this.onBroadcast = onBroadcast;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getPlayerContext(socketId: string): { room: Room; seat: number; player: PlayerSeat } | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;
    const idx = room.players.findIndex((p) => p && p.id === ref.playerId);
    if (idx === -1 || !room.players[idx]) return null;
    return { room, seat: idx, player: room.players[idx]! };
  }

  createRoom(socketId: string, playerName: string, playerId: string): { room: Room; seat: number } {
    this.leaveCurrentRoom(socketId);

    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const settings: RoomSettings = {
      minFan: 3,
      maxFan: 8,
      enableFlowers: true,
      startingPoints: 500,
      turnTimeLimitSec: 0,
    };

    const host: PlayerSeat = {
      seat: 0,
      id: playerId,
      socketId,
      name: playerName.trim() || '玩家 1',
      isBot: false,
      isConnected: true,
      points: settings.startingPoints,
      hand: [],
      melds: [],
      flowers: [],
      discards: [],
    };

    const room: Room = {
      code,
      hostId: playerId,
      phase: 'lobby',
      settings,
      prevalentWindIndex: 0,
      roundNumber: 1,
      dealerSeat: 0,
      currentTurnSeat: 0,
      wall: [],
      players: [host, null, null, null],
      lastDiscard: null,
      lastDrawnTile: null,
      lastDrawWasKongReplacement: false,
      isFirstTurnDealer: false,
      pendingRobbingKong: null,
      claimOptionsBySeat: new Map(),
      claimDecisions: new Map(),
      lastActionBanner: null,
      roundResult: null,
      chat: [],
      botTimers: [],
      turnTimer: null,
      turnDeadline: null,
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { roomCode: code, playerId });
    return { room, seat: 0 };
  }

  joinRoom(
    roomCode: string,
    socketId: string,
    playerName: string,
    playerId: string
  ): { room?: Room; seat?: number; error?: string } {
    const code = roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { error: '找不到此房間，請檢查房間號碼。' };
    }

    // Reconnecting player?
    const existingIdx = room.players.findIndex((p) => p && p.id === playerId);
    if (existingIdx !== -1 && room.players[existingIdx]) {
      const p = room.players[existingIdx]!;
      p.socketId = socketId;
      p.isConnected = true;
      if (playerName.trim()) p.name = playerName.trim();
      this.socketToRoom.set(socketId, { roomCode: code, playerId });
      this.onBroadcast(room);
      return { room, seat: existingIdx };
    }

    if (room.phase !== 'lobby') {
      return { error: '此房間的牌局已經開始。' };
    }

    // Find an empty seat, or replace a bot if full
    let openSeat = room.players.findIndex((p) => p === null);
    if (openSeat === -1) {
      openSeat = room.players.findIndex((p) => p && p.isBot);
    }
    if (openSeat === -1) {
      return { error: '房間已滿（4/4 位真人玩家）。' };
    }

    this.leaveCurrentRoom(socketId);

    room.players[openSeat] = {
      seat: openSeat,
      id: playerId,
      socketId,
      name: playerName.trim() || `玩家 ${openSeat + 1}`,
      isBot: false,
      isConnected: true,
      points: room.settings.startingPoints,
      hand: [],
      melds: [],
      flowers: [],
      discards: [],
    };

    this.socketToRoom.set(socketId, { roomCode: code, playerId });
    this.onBroadcast(room);
    return { room, seat: openSeat };
  }

  handleDisconnect(socketId: string): void {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    this.socketToRoom.delete(socketId);

    if (room.phase === 'lobby') {
      room.players[player.seat] = null;
      this.ensureHostOrCleanup(room);
      if (this.rooms.has(room.code)) {
        this.onBroadcast(room);
      }
    } else {
      player.isConnected = false;
      player.socketId = null;
      this.onBroadcast(room);
    }
  }

  leaveCurrentRoom(socketId: string): void {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    this.socketToRoom.delete(socketId);

    if (room.phase === 'lobby') {
      room.players[player.seat] = null;
      this.ensureHostOrCleanup(room);
      if (this.rooms.has(room.code)) {
        this.onBroadcast(room);
      }
    } else {
      // Convert to bot so the game can continue smoothly
      player.isBot = true;
      player.isConnected = true;
      player.socketId = null;
      player.name = `${player.name}（電腦代打）`;
      this.ensureHostOrCleanup(room);
      if (this.rooms.has(room.code)) {
        this.onBroadcast(room);
        this.scheduleBotActions(room);
      }
    }
  }

  private ensureHostOrCleanup(room: Room): void {
    const humans = room.players.filter((p) => p && !p.isBot) as PlayerSeat[];
    if (humans.length === 0) {
      this.clearBotTimers(room);
      this.clearTurnTimer(room);
      this.rooms.delete(room.code);
      return;
    }
    if (!humans.some((h) => h.id === room.hostId)) {
      room.hostId = humans[0].id;
    }
  }

  updateSettings(socketId: string, partial: Partial<RoomSettings>): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    const { room, player } = ctx;
    if (room.hostId !== player.id) return '只有房主可以更改房間規則。';
    if (room.phase !== 'lobby') return '只能在牌局大廳修改規則。';

    room.settings = { ...room.settings, ...partial };
    for (const p of room.players) {
      if (p) p.points = room.settings.startingPoints;
    }
    this.onBroadcast(room);
    return null;
  }

  addBot(socketId: string, seatIndex?: number): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    const { room, player } = ctx;
    if (room.hostId !== player.id) return '只有房主可以加入電腦雀友。';
    if (room.phase !== 'lobby') return '牌局開始後無法加入電腦。';

    const targetSeat =
      seatIndex !== undefined && seatIndex >= 0 && seatIndex < 4 && room.players[seatIndex] === null
        ? seatIndex
        : room.players.findIndex((p) => p === null);

    if (targetSeat === -1) return '四個座位已滿。';

    const usedNames = new Set(room.players.filter(Boolean).map((p) => p!.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `電腦雀友 ${targetSeat + 1}`;

    room.players[targetSeat] = {
      seat: targetSeat,
      id: `bot-${room.code}-${targetSeat}-${Date.now()}`,
      socketId: null,
      name: botName,
      isBot: true,
      isConnected: true,
      points: room.settings.startingPoints,
      hand: [],
      melds: [],
      flowers: [],
      discards: [],
    };

    this.onBroadcast(room);
    return null;
  }

  removeBot(socketId: string, seatIndex: number): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    const { room, player } = ctx;
    if (room.hostId !== player.id) return '只有房主可以移除電腦雀友。';
    if (room.phase !== 'lobby') return '牌局開始後無法移除電腦。';

    const target = room.players[seatIndex];
    if (!target || !target.isBot) return '該座位沒有電腦雀友。';

    room.players[seatIndex] = null;
    this.onBroadcast(room);
    return null;
  }

  startGame(socketId: string): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    const { room, player } = ctx;
    if (room.hostId !== player.id) return '只有房主可以開始牌局。';
    if (room.phase !== 'lobby') return '牌局已經開始。';

    // Auto-fill any empty seats with AI bots
    for (let s = 0; s < 4; s++) {
      if (!room.players[s]) {
        const usedNames = new Set(room.players.filter(Boolean).map((p) => p!.name));
        const botName = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `電腦雀友 ${s + 1}`;
        room.players[s] = {
          seat: s,
          id: `bot-${room.code}-${s}-${Date.now()}`,
          socketId: null,
          name: botName,
          isBot: true,
          isConnected: true,
          points: room.settings.startingPoints,
          hand: [],
          melds: [],
          flowers: [],
          discards: [],
        };
      }
    }

    room.prevalentWindIndex = 0;
    room.roundNumber = 1;
    room.dealerSeat = 0;
    this.startRound(room);
    return null;
  }

  nextRound(socketId: string): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    const { room } = ctx;
    if (room.phase !== 'round_over') return '本局尚未結束。';

    const res = room.roundResult;
    // Dealer retains seat if dealer won or round was a draw; otherwise rotates
    const dealerRetains =
      res?.type === 'draw' || (res?.type === 'win' && res.winnerSeat === room.dealerSeat);

    if (!dealerRetains) {
      room.dealerSeat = (room.dealerSeat + 1) % 4;
      if (room.dealerSeat === 0) {
        room.prevalentWindIndex = (room.prevalentWindIndex + 1) % 4;
      }
    }
    room.roundNumber++;
    this.startRound(room);
    return null;
  }

  private getSeatWind(room: Room, seat: number): Wind {
    const offset = (seat - room.dealerSeat + 4) % 4;
    return WINDS[offset];
  }

  private getPrevalentWind(room: Room): Wind {
    return WINDS[room.prevalentWindIndex % 4];
  }

  private clearBotTimers(room: Room): void {
    for (const t of room.botTimers) clearTimeout(t);
    room.botTimers = [];
  }

  private clearTurnTimer(room: Room): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    room.turnDeadline = null;
  }

  private scheduleTurnTimer(room: Room): void {
    this.clearTurnTimer(room);
    const limitSec = room.settings.turnTimeLimitSec;
    if (!limitSec || limitSec <= 0) return;

    if (room.phase === 'playing_turn') {
      const turnSeat = room.currentTurnSeat;
      const roundNum = room.roundNumber;
      room.turnDeadline = Date.now() + limitSec * 1000;
      room.turnTimer = setTimeout(() => {
        if (
          room.phase !== 'playing_turn' ||
          room.currentTurnSeat !== turnSeat ||
          room.roundNumber !== roundNum
        ) {
          return;
        }
        const p = room.players[turnSeat];
        if (!p || p.hand.length === 0) return;
        const autoTile =
          (room.lastDrawnTile && p.hand.find((t) => t.id === room.lastDrawnTile!.id)) ||
          p.hand[p.hand.length - 1];
        room.lastActionBanner = {
          seat: turnSeat,
          playerName: p.name,
          zh: '超時自動打牌',
          en: 'Auto-Discard (Timeout)',
          timestamp: Date.now(),
        };
        this.executeDiscard(room, turnSeat, autoTile.id);
      }, limitSec * 1000);
    } else if (room.phase === 'waiting_claims') {
      const roundNum = room.roundNumber;
      room.turnDeadline = Date.now() + limitSec * 1000;
      room.turnTimer = setTimeout(() => {
        if (room.phase !== 'waiting_claims' || room.roundNumber !== roundNum) return;
        for (const seat of room.claimOptionsBySeat.keys()) {
          if (!room.claimDecisions.has(seat)) {
            room.claimDecisions.set(seat, { type: 'pass' });
          }
        }
        this.resolveClaims(room);
      }, limitSec * 1000);
    }
  }

  private drawFromFront(room: Room): Tile | null {
    return room.wall.shift() ?? null;
  }

  private drawFromBack(room: Room): Tile | null {
    return room.wall.pop() ?? null;
  }

  /**
   * Draws a tile for `seat`, automatically exposing any Flower tiles and drawing replacements from the back of the wall.
   */
  private drawTileWithFlowerReplacement(
    room: Room,
    seat: number,
    fromBack: boolean
  ): { tile: Tile | null; drewFlower: boolean } {
    const p = room.players[seat]!;
    let drewFlower = false;

    while (room.wall.length > 0) {
      const drawn = fromBack ? this.drawFromBack(room) : this.drawFromFront(room);
      if (!drawn) return { tile: null, drewFlower };

      if (isFlower(drawn.code)) {
        p.flowers.push(drawn);
        drewFlower = true;
        fromBack = true; // Replacement tiles come from back of wall
        continue;
      }

      p.hand.push(drawn);
      return { tile: drawn, drewFlower };
    }

    return { tile: null, drewFlower };
  }

  private startRound(room: Room): void {
    this.clearBotTimers(room);
    room.wall = shuffleDeck(createDeck(room.settings.enableFlowers));
    room.phase = 'playing_turn';
    room.currentTurnSeat = room.dealerSeat;
    room.lastDiscard = null;
    room.lastDrawnTile = null;
    room.lastDrawWasKongReplacement = false;
    room.isFirstTurnDealer = true;
    room.pendingRobbingKong = null;
    room.claimOptionsBySeat.clear();
    room.claimDecisions.clear();
    room.roundResult = null;
    room.lastActionBanner = {
      seat: room.dealerSeat,
      playerName: room.players[room.dealerSeat]!.name,
      zh: '開局！',
      en: 'New Round!',
      timestamp: Date.now(),
    };

    for (let s = 0; s < 4; s++) {
      const p = room.players[s]!;
      p.hand = [];
      p.melds = [];
      p.flowers = [];
      p.discards = [];
    }

    // Deal 13 tiles to each player, 14 to dealer
    for (let i = 0; i < 13; i++) {
      for (let offset = 0; offset < 4; offset++) {
        const s = (room.dealerSeat + offset) % 4;
        const tile = this.drawFromFront(room);
        if (tile) room.players[s]!.hand.push(tile);
      }
    }
    const dealerExtra = this.drawFromFront(room);
    if (dealerExtra) {
      room.players[room.dealerSeat]!.hand.push(dealerExtra);
      room.lastDrawnTile = dealerExtra;
    }

    // Initial flower replacement (補花) for all 4 seats
    for (let offset = 0; offset < 4; offset++) {
      const s = (room.dealerSeat + offset) % 4;
      const p = room.players[s]!;
      let hasFlower = true;
      while (hasFlower) {
        const fIdx = p.hand.findIndex((t) => isFlower(t.code));
        if (fIdx === -1) {
          hasFlower = false;
        } else {
          const [flower] = p.hand.splice(fIdx, 1);
          p.flowers.push(flower);
          const rep = this.drawFromBack(room);
          if (rep) {
            p.hand.push(rep);
            if (s === room.dealerSeat) room.lastDrawnTile = rep;
          }
        }
      }
      p.hand = sortTiles(p.hand);
    }

    this.scheduleTurnTimer(room);
    this.onBroadcast(room);
    this.scheduleBotActions(room);
  }

  discardTile(socketId: string, tileId: string): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    return this.executeDiscard(ctx.room, ctx.seat, tileId);
  }

  private executeDiscard(room: Room, seat: number, tileId: string): string | null {
    if (room.phase !== 'playing_turn' || room.currentTurnSeat !== seat) {
      return '尚未輪到你打牌。';
    }
    const p = room.players[seat]!;
    const idx = p.hand.findIndex((t) => t.id === tileId);
    if (idx === -1) return '手牌中找不到這張牌。';

    const [tile] = p.hand.splice(idx, 1);
    this.clearTurnTimer(room);
    p.hand = sortTiles(p.hand);
    p.discards.push(tile);

    room.lastDiscard = { tile, fromSeat: seat };
    room.lastDrawnTile = null;
    room.lastDrawWasKongReplacement = false;
    room.isFirstTurnDealer = false;
    room.pendingRobbingKong = null;

    // Compute claim options for the other 3 players
    room.claimOptionsBySeat.clear();
    room.claimDecisions.clear();

    let anyoneCanClaim = false;
    for (let s = 0; s < 4; s++) {
      if (s === seat) continue;
      const other = room.players[s]!;
      const opts = getClaimOptionsForPlayer({
        playerSeat: s,
        discardSeat: seat,
        discardTile: tile,
        hand: other.hand,
        melds: other.melds,
        flowers: other.flowers,
        seatWind: this.getSeatWind(room, s),
        prevalentWind: this.getPrevalentWind(room),
        settings: room.settings,
        wallRemaining: room.wall.length,
      });
      if (opts.length > 0) {
        room.claimOptionsBySeat.set(s, opts);
        anyoneCanClaim = true;
      }
    }

    if (anyoneCanClaim) {
      room.phase = 'waiting_claims';
      this.scheduleTurnTimer(room);
      this.onBroadcast(room);
      this.scheduleBotActions(room);
    } else {
      this.advanceTurnToNextPlayer(room, (seat + 1) % 4);
    }

    return null;
  }

  submitSelfAction(
    socketId: string,
    action: { type: 'self_win' | 'kong_concealed' | 'kong_added'; tileCode?: TileCode }
  ): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    return this.executeSelfAction(ctx.room, ctx.seat, action);
  }

  private executeSelfAction(
    room: Room,
    seat: number,
    action: { type: 'self_win' | 'kong_concealed' | 'kong_added'; tileCode?: TileCode }
  ): string | null {
    if (room.phase !== 'playing_turn' || room.currentTurnSeat !== seat) {
      return '尚未輪到你的回合。';
    }
    const p = room.players[seat]!;
    const selfOpts = getSelfActionsForPlayer({
      hand: p.hand,
      melds: p.melds,
      flowers: p.flowers,
      drawnTile: room.lastDrawnTile,
      seatWind: this.getSeatWind(room, seat),
      prevalentWind: this.getPrevalentWind(room),
      settings: room.settings,
      wallRemaining: room.wall.length,
      isKongReplacement: room.lastDrawWasKongReplacement,
      isFirstTurnDealer: room.isFirstTurnDealer && seat === room.dealerSeat,
    });

    if (action.type === 'self_win') {
      if (!selfOpts.canSelfWin || !selfOpts.selfWinPreview || !room.lastDrawnTile) {
        return '目前無法宣告自摸食糊。';
      }
      this.finishRoundWithWin(room, seat, undefined, room.lastDrawnTile, selfOpts.selfWinPreview);
      return null;
    }

    if (action.type === 'kong_concealed') {
      const code = action.tileCode;
      if (!code || !selfOpts.concealedKongs.includes(code)) {
        return '無效的暗槓操作。';
      }
      const kongTiles = p.hand.filter((t) => t.code === code).slice(0, 4);
      const kongIds = new Set(kongTiles.map((t) => t.id));
      p.hand = p.hand.filter((t) => !kongIds.has(t.id));
      p.melds.push({ type: 'kong_concealed', tiles: kongTiles });
      room.lastActionBanner = {
        seat,
        playerName: p.name,
        zh: '暗槓！',
        en: 'Concealed Kong!',
        timestamp: Date.now(),
      };
      this.drawKongReplacementAndContinue(room, seat);
      return null;
    }

    if (action.type === 'kong_added') {
      const code = action.tileCode;
      if (!code || !selfOpts.addedKongs.includes(code)) {
        return '無效的加槓操作。';
      }
      const tileIdx = p.hand.findIndex((t) => t.code === code);
      const meld = p.melds.find((m) => m.type === 'pong' && m.tiles[0].code === code);
      if (tileIdx === -1 || !meld) return '無效的加槓操作。';

      const [addedTile] = p.hand.splice(tileIdx, 1);
      meld.type = 'kong_added';
      meld.tiles.push(addedTile);

      room.lastActionBanner = {
        seat,
        playerName: p.name,
        zh: '加槓！',
        en: 'Added Kong!',
        timestamp: Date.now(),
      };

      // Check if anyone can Rob the Kong (搶槓)
      room.claimOptionsBySeat.clear();
      room.claimDecisions.clear();
      let anyoneCanRob = false;
      for (let s = 0; s < 4; s++) {
        if (s === seat) continue;
        const other = room.players[s]!;
        const opts = getClaimOptionsForPlayer({
          playerSeat: s,
          discardSeat: seat,
          discardTile: addedTile,
          hand: other.hand,
          melds: other.melds,
          flowers: other.flowers,
          seatWind: this.getSeatWind(room, s),
          prevalentWind: this.getPrevalentWind(room),
          settings: room.settings,
          wallRemaining: room.wall.length,
          isRobbingKong: true,
        });
        if (opts.length > 0) {
          room.claimOptionsBySeat.set(s, opts);
          anyoneCanRob = true;
        }
      }

      if (anyoneCanRob) {
        room.pendingRobbingKong = { kongSeat: seat, tile: addedTile };
        room.lastDiscard = { tile: addedTile, fromSeat: seat };
        room.phase = 'waiting_claims';
        this.scheduleTurnTimer(room);
        this.onBroadcast(room);
        this.scheduleBotActions(room);
      } else {
        this.drawKongReplacementAndContinue(room, seat);
      }
      return null;
    }

    return '未知的操作。';
  }

  private drawKongReplacementAndContinue(room: Room, seat: number): void {
    if (room.wall.length === 0) {
      this.finishRoundWithDraw(room);
      return;
    }
    const { tile } = this.drawTileWithFlowerReplacement(room, seat, true);
    if (!tile) {
      this.finishRoundWithDraw(room);
      return;
    }
    room.currentTurnSeat = seat;
    room.phase = 'playing_turn';
    room.lastDrawnTile = tile;
    room.lastDrawWasKongReplacement = true;
    room.isFirstTurnDealer = false;
    this.scheduleTurnTimer(room);
    this.onBroadcast(room);
    this.scheduleBotActions(room);
  }

  submitClaim(
    socketId: string,
    claim: { type: ClaimType; chowCombo?: [TileCode, TileCode] }
  ): string | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return '你目前不在房間內。';
    return this.executeClaimDecision(ctx.room, ctx.seat, claim);
  }

  private executeClaimDecision(
    room: Room,
    seat: number,
    claim: { type: ClaimType; chowCombo?: [TileCode, TileCode] }
  ): string | null {
    if (room.phase !== 'waiting_claims') return '目前沒有可叫牌的時機。';
    const options = room.claimOptionsBySeat.get(seat);
    if (!options || options.length === 0) return '你沒有可用的叫牌選項。';
    if (room.claimDecisions.has(seat)) return '已提交叫牌決定。';

    if (claim.type !== 'pass' && !options.some((o) => o.type === claim.type)) {
      return '無效的叫牌選項。';
    }

    room.claimDecisions.set(seat, claim);

    // Check if all eligible players have responded
    if (room.claimDecisions.size >= room.claimOptionsBySeat.size) {
      this.resolveClaims(room);
    } else {
      this.onBroadcast(room);
    }
    return null;
  }

  private resolveClaims(room: Room): void {
    this.clearBotTimers(room);
    this.clearTurnTimer(room);
    const lastDiscard = room.lastDiscard;
    if (!lastDiscard) return;

    const fromSeat = lastDiscard.fromSeat;
    const priorityRank: Record<ClaimType, number> = {
      pass: 0,
      chow: 1,
      pong: 2,
      kong: 2,
      win: 3,
    };

    let bestSeat: number | null = null;
    let bestDecision: PendingClaimDecision | null = null;
    let bestPriority = 0;

    // Iterate in turn order starting after discarder so closest player wins ties (截糊)
    for (let offset = 1; offset <= 3; offset++) {
      const s = (fromSeat + offset) % 4;
      const dec = room.claimDecisions.get(s);
      if (!dec || dec.type === 'pass') continue;
      const prio = priorityRank[dec.type];
      if (prio > bestPriority) {
        bestPriority = prio;
        bestSeat = s;
        bestDecision = dec;
      }
    }

    room.claimOptionsBySeat.clear();
    room.claimDecisions.clear();

    // If everyone passed
    if (bestSeat === null || !bestDecision) {
      if (room.pendingRobbingKong) {
        const kongSeat = room.pendingRobbingKong.kongSeat;
        room.pendingRobbingKong = null;
        room.lastDiscard = null;
        this.drawKongReplacementAndContinue(room, kongSeat);
      } else {
        this.advanceTurnToNextPlayer(room, (fromSeat + 1) % 4);
      }
      return;
    }

    const claimer = room.players[bestSeat]!;
    const tile = lastDiscard.tile;
    const isRobbing = room.pendingRobbingKong !== null;

    if (bestDecision.type === 'win') {
      const breakdown = evaluateWinningHand({
        concealedTiles: [...claimer.hand, tile],
        melds: claimer.melds,
        flowers: claimer.flowers,
        winningTile: tile,
        isSelfDraw: false,
        isRobbingKong: isRobbing,
        isLastTile: room.wall.length === 0,
        seatWind: this.getSeatWind(room, bestSeat),
        prevalentWind: this.getPrevalentWind(room),
        enableFlowers: room.settings.enableFlowers,
        maxFan: room.settings.maxFan,
      });
      // Remove tile from discarder's discard pile if normal discard
      if (!isRobbing) {
        const discarder = room.players[fromSeat]!;
        const dIdx = discarder.discards.findIndex((t) => t.id === tile.id);
        if (dIdx !== -1) discarder.discards.splice(dIdx, 1);
      }
      claimer.hand.push(tile);
      room.pendingRobbingKong = null;
      this.finishRoundWithWin(room, bestSeat, fromSeat, tile, breakdown);
      return;
    }

    // Remove claimed tile from discarder's discard river
    const discarder = room.players[fromSeat]!;
    const dIdx = discarder.discards.findIndex((t) => t.id === tile.id);
    if (dIdx !== -1) discarder.discards.splice(dIdx, 1);
    room.lastDiscard = null;

    if (bestDecision.type === 'pong') {
      const matching = claimer.hand.filter((t) => t.code === tile.code).slice(0, 2);
      const ids = new Set(matching.map((t) => t.id));
      claimer.hand = claimer.hand.filter((t) => !ids.has(t.id));
      claimer.melds.push({
        type: 'pong',
        tiles: [...matching, tile],
        fromSeat,
      });
      room.lastActionBanner = {
        seat: bestSeat,
        playerName: claimer.name,
        zh: '碰！',
        en: 'Pong!',
        timestamp: Date.now(),
      };
      room.currentTurnSeat = bestSeat;
      room.phase = 'playing_turn';
      room.lastDrawnTile = null;
      this.scheduleTurnTimer(room);
      this.onBroadcast(room);
      this.scheduleBotActions(room);
      return;
    }

    if (bestDecision.type === 'kong') {
      const matching = claimer.hand.filter((t) => t.code === tile.code).slice(0, 3);
      const ids = new Set(matching.map((t) => t.id));
      claimer.hand = claimer.hand.filter((t) => !ids.has(t.id));
      claimer.melds.push({
        type: 'kong_exposed',
        tiles: [...matching, tile],
        fromSeat,
      });
      room.lastActionBanner = {
        seat: bestSeat,
        playerName: claimer.name,
        zh: '明槓！',
        en: 'Kong!',
        timestamp: Date.now(),
      };
      this.drawKongReplacementAndContinue(room, bestSeat);
      return;
    }

    if (bestDecision.type === 'chow') {
      const combo = bestDecision.chowCombo;
      const usedTiles: Tile[] = [];
      if (combo) {
        for (const c of combo) {
          const tIdx = claimer.hand.findIndex(
            (t) => t.code === c && !usedTiles.some((u) => u.id === t.id)
          );
          if (tIdx !== -1) usedTiles.push(claimer.hand[tIdx]);
        }
      }
      const usedIds = new Set(usedTiles.map((t) => t.id));
      claimer.hand = claimer.hand.filter((t) => !usedIds.has(t.id));
      const meldTiles = sortTiles([...usedTiles, tile]);
      claimer.melds.push({
        type: 'chow',
        tiles: meldTiles,
        fromSeat,
      });
      room.lastActionBanner = {
        seat: bestSeat,
        playerName: claimer.name,
        zh: '上！',
        en: 'Chow!',
        timestamp: Date.now(),
      };
      room.currentTurnSeat = bestSeat;
      room.phase = 'playing_turn';
      room.lastDrawnTile = null;
      this.scheduleTurnTimer(room);
      this.onBroadcast(room);
      this.scheduleBotActions(room);
    }
  }

  private advanceTurnToNextPlayer(room: Room, nextSeat: number): void {
    if (room.wall.length === 0) {
      this.finishRoundWithDraw(room);
      return;
    }

    const { tile } = this.drawTileWithFlowerReplacement(room, nextSeat, false);
    if (!tile) {
      this.finishRoundWithDraw(room);
      return;
    }

    room.currentTurnSeat = nextSeat;
    room.phase = 'playing_turn';
    room.lastDrawnTile = tile;
    room.lastDrawWasKongReplacement = false;
    room.isFirstTurnDealer = false;

    this.scheduleTurnTimer(room);
    this.onBroadcast(room);
    this.scheduleBotActions(room);
  }

  private finishRoundWithWin(
    room: Room,
    winnerSeat: number,
    loserSeat: number | undefined,
    winningTile: Tile,
    breakdown: ReturnType<typeof evaluateWinningHand>
  ): void {
    this.clearBotTimers(room);
    this.clearTurnTimer(room);
    const deltas = calculatePointDeltas(winnerSeat, loserSeat, breakdown.basePoints);
    for (let s = 0; s < 4; s++) {
      room.players[s]!.points += deltas[s];
    }

    const winner = room.players[winnerSeat]!;
    room.phase = 'round_over';
    room.lastActionBanner = {
      seat: winnerSeat,
      playerName: winner.name,
      zh: loserSeat === undefined ? '自摸食糊！' : '食糊！',
      en: loserSeat === undefined ? 'Self-Draw Win!' : 'Mahjong Win!',
      timestamp: Date.now(),
    };
    room.roundResult = {
      type: 'win',
      winnerSeat,
      loserSeat,
      isSelfDraw: loserSeat === undefined,
      winningTile,
      breakdown,
      pointDeltas: deltas,
      hands: [
        sortTiles(room.players[0]!.hand),
        sortTiles(room.players[1]!.hand),
        sortTiles(room.players[2]!.hand),
        sortTiles(room.players[3]!.hand),
      ],
    };

    this.onBroadcast(room);
  }

  private finishRoundWithDraw(room: Room): void {
    this.clearBotTimers(room);
    this.clearTurnTimer(room);
    room.phase = 'round_over';
    room.lastActionBanner = {
      seat: room.dealerSeat,
      playerName: '牌局',
      zh: '流局！',
      en: 'Draw Game (Wall Exhausted)',
      timestamp: Date.now(),
    };
    room.roundResult = {
      type: 'draw',
      pointDeltas: [0, 0, 0, 0],
      hands: [
        sortTiles(room.players[0]!.hand),
        sortTiles(room.players[1]!.hand),
        sortTiles(room.players[2]!.hand),
        sortTiles(room.players[3]!.hand),
      ],
    };
    this.onBroadcast(room);
  }

  addChatMessage(socketId: string, text: string): ChatMessage | null {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return null;
    const trimmed = text.trim().slice(0, 160);
    if (!trimmed) return null;
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderName: ctx.player.name,
      senderSeat: ctx.seat,
      text: trimmed,
      timestamp: Date.now(),
    };
    ctx.room.chat.push(msg);
    if (ctx.room.chat.length > 50) ctx.room.chat.shift();
    return msg;
  }

  private scheduleBotActions(room: Room): void {
    if (room.phase === 'playing_turn') {
      const current = room.players[room.currentTurnSeat];
      if (!current || !current.isBot) return;

      const timer = setTimeout(() => {
        if (room.phase !== 'playing_turn' || room.currentTurnSeat !== current.seat) return;

        // Check self-draw win or kong first
        const selfOpts = getSelfActionsForPlayer({
          hand: current.hand,
          melds: current.melds,
          flowers: current.flowers,
          drawnTile: room.lastDrawnTile,
          seatWind: this.getSeatWind(room, current.seat),
          prevalentWind: this.getPrevalentWind(room),
          settings: room.settings,
          wallRemaining: room.wall.length,
          isKongReplacement: room.lastDrawWasKongReplacement,
          isFirstTurnDealer: room.isFirstTurnDealer && current.seat === room.dealerSeat,
        });

        if (selfOpts.canSelfWin) {
          this.executeSelfAction(room, current.seat, { type: 'self_win' });
          return;
        }
        if (selfOpts.concealedKongs.length > 0) {
          this.executeSelfAction(room, current.seat, {
            type: 'kong_concealed',
            tileCode: selfOpts.concealedKongs[0],
          });
          return;
        }
        if (selfOpts.addedKongs.length > 0) {
          this.executeSelfAction(room, current.seat, {
            type: 'kong_added',
            tileCode: selfOpts.addedKongs[0],
          });
          return;
        }

        const chosen = chooseBotDiscard(
          current.hand,
          current.melds,
          this.getSeatWind(room, current.seat),
          this.getPrevalentWind(room)
        );
        this.executeDiscard(room, current.seat, chosen.id);
      }, 650 + Math.floor(Math.random() * 350));

      room.botTimers.push(timer);
    } else if (room.phase === 'waiting_claims') {
      for (const [seat, options] of room.claimOptionsBySeat.entries()) {
        const p = room.players[seat];
        if (!p || !p.isBot || room.claimDecisions.has(seat)) continue;

        const timer = setTimeout(() => {
          if (room.phase !== 'waiting_claims' || room.claimDecisions.has(seat)) return;
          if (!room.lastDiscard) return;
          const decision = chooseBotClaim(
            options,
            room.lastDiscard.tile.code,
            p.hand,
            p.melds,
            this.getSeatWind(room, seat),
            this.getPrevalentWind(room),
            room.settings.minFan
          );
          this.executeClaimDecision(room, seat, decision);
        }, 450 + Math.floor(Math.random() * 350));

        room.botTimers.push(timer);
      }
    }
  }

  buildSnapshotForSeat(room: Room, viewerSeat: number): GameStateSnapshot {
    const players: (PlayerPublicState | null)[] = room.players.map((p, idx) => {
      if (!p) return null;
      const revealHand = idx === viewerSeat || room.phase === 'round_over';
      return {
        seat: p.seat,
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        isConnected: p.isConnected,
        isHost: p.id === room.hostId,
        seatWind: this.getSeatWind(room, p.seat),
        points: p.points,
        handCount: p.hand.length,
        hand: revealHand ? p.hand : undefined,
        melds: p.melds,
        flowers: p.flowers,
        discards: p.discards,
      };
    });

    const myPlayer = room.players[viewerSeat];
    const myClaimOptions =
      room.phase === 'waiting_claims' ? room.claimOptionsBySeat.get(viewerSeat) ?? [] : [];
    const hasSubmittedClaim = room.claimDecisions.has(viewerSeat);

    let mySelfActions = null;
    if (room.phase === 'playing_turn' && room.currentTurnSeat === viewerSeat && myPlayer) {
      mySelfActions = getSelfActionsForPlayer({
        hand: myPlayer.hand,
        melds: myPlayer.melds,
        flowers: myPlayer.flowers,
        drawnTile: room.lastDrawnTile,
        seatWind: this.getSeatWind(room, viewerSeat),
        prevalentWind: this.getPrevalentWind(room),
        settings: room.settings,
        wallRemaining: room.wall.length,
        isKongReplacement: room.lastDrawWasKongReplacement,
        isFirstTurnDealer: room.isFirstTurnDealer && viewerSeat === room.dealerSeat,
      });
    }

    return {
      roomCode: room.code,
      phase: room.phase,
      settings: room.settings,
      prevalentWind: this.getPrevalentWind(room),
      roundNumber: room.roundNumber,
      dealerSeat: room.dealerSeat,
      currentTurnSeat: room.currentTurnSeat,
      wallRemaining: room.wall.length,
      players,
      lastDiscard: room.lastDiscard,
      turnDeadline: room.turnDeadline,
      mySeat: viewerSeat,
      myClaimOptions,
      hasSubmittedClaim,
      mySelfActions,
      lastActionBanner: room.lastActionBanner,
      roundResult: room.roundResult,
    };
  }
}
