export type Suit = 'man' | 'pin' | 'sou' | 'wind' | 'dragon' | 'flower';

export type Wind = 'E' | 'S' | 'W' | 'N';

/**
 * Tile code format:
 * - Characters (萬): 1m..9m
 * - Circles (筒):    1p..9p
 * - Bamboos (索):    1s..9s
 * - Winds (風):      E, S, W, N
 * - Dragons (箭):    C (Red/中), F (Green/發), B (White/白)
 * - Flowers (花):    f1..f4 (Seasons 春夏秋冬), f5..f8 (Flowers 梅蘭菊竹)
 */
export type TileCode =
  | '1m' | '2m' | '3m' | '4m' | '5m' | '6m' | '7m' | '8m' | '9m'
  | '1p' | '2p' | '3p' | '4p' | '5p' | '6p' | '7p' | '8p' | '9p'
  | '1s' | '2s' | '3s' | '4s' | '5s' | '6s' | '7s' | '8s' | '9s'
  | 'E' | 'S' | 'W' | 'N'
  | 'C' | 'F' | 'B'
  | 'f1' | 'f2' | 'f3' | 'f4' | 'f5' | 'f6' | 'f7' | 'f8';

export interface Tile {
  id: string; // Unique instance id e.g. "1m-0"
  code: TileCode;
}

export type MeldType = 'chow' | 'pong' | 'kong_exposed' | 'kong_concealed' | 'kong_added';

export interface Meld {
  type: MeldType;
  tiles: Tile[];
  fromSeat?: number; // Seat index of player who discarded the claimed tile
}

export interface RoomSettings {
  minFan: number; // 3 (Standard HK Old Style) or 0 (Casual / 雞糊)
  maxFan: number; // 8 or 10 (Cap / 滿糊)
  enableFlowers: boolean; // true = 144 tiles, false = 136 tiles
  startingPoints: number; // e.g. 500
  turnTimeLimitSec: number; // 0 = no limit, or e.g. 10, 15, 30 seconds
}

export interface FanItem {
  id: string;
  zh: string;
  en: string;
  fan: number;
}

export interface WinBreakdown {
  isWin: boolean;
  fanItems: FanItem[];
  rawFan: number;
  cappedFan: number;
  basePoints: number;
  isLimit: boolean;
}

export interface PlayerPublicState {
  seat: number; // 0=East, 1=South, 2=West, 3=North (relative to initial seating)
  id: string;
  name: string;
  isBot: boolean;
  isConnected: boolean;
  isHost: boolean;
  seatWind: Wind;
  points: number;
  handCount: number;
  /** Only populated for the viewing player, or everyone at round end */
  hand?: Tile[];
  melds: Meld[];
  flowers: Tile[];
  discards: Tile[];
}

export type ClaimType = 'pass' | 'chow' | 'pong' | 'kong' | 'win';

export interface ClaimOption {
  type: Exclude<ClaimType, 'pass'>;
  /** For chow, the two tiles from hand that combine with the discard */
  chowCombos?: [TileCode, TileCode][];
  /** For win, preview of the fan breakdown */
  winPreview?: WinBreakdown;
}

export interface SelfActionOption {
  canSelfWin: boolean;
  selfWinPreview?: WinBreakdown;
  concealedKongs: TileCode[];
  addedKongs: TileCode[];
}

export interface LastDiscardInfo {
  tile: Tile;
  fromSeat: number;
}

export interface RoundResult {
  type: 'win' | 'draw';
  winnerSeat?: number;
  loserSeat?: number; // undefined if self-draw
  isSelfDraw?: boolean;
  winningTile?: Tile;
  breakdown?: WinBreakdown;
  pointDeltas: [number, number, number, number];
  hands: [Tile[], Tile[], Tile[], Tile[]];
}

export type GamePhase =
  | 'lobby'
  | 'playing_turn' // Current player must discard (or self-win / kong)
  | 'waiting_claims' // Waiting for other players to claim/pass the last discard
  | 'round_over';

export interface GameStateSnapshot {
  roomCode: string;
  phase: GamePhase;
  settings: RoomSettings;
  prevalentWind: Wind;
  roundNumber: number; // 1..16+
  dealerSeat: number;
  currentTurnSeat: number;
  wallRemaining: number;
  players: (PlayerPublicState | null)[]; // Always length 4
  lastDiscard: LastDiscardInfo | null;
  turnDeadline: number | null; // Epoch ms when current turn/claim window expires
  mySeat: number;
  myClaimOptions: ClaimOption[];
  hasSubmittedClaim: boolean;
  mySelfActions: SelfActionOption | null;
  lastActionBanner: {
    seat: number;
    playerName: string;
    zh: string;
    en: string;
    timestamp: number;
  } | null;
  roundResult: RoundResult | null;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderSeat: number;
  text: string;
  timestamp: number;
}
