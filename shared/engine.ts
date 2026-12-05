import { evaluateWinningHand } from './scoring';
import { getRank, getSuit, isSuited, makeSuitedCode } from './tiles';
import {
  ClaimOption,
  Meld,
  RoomSettings,
  SelfActionOption,
  Tile,
  TileCode,
  Wind,
  WinBreakdown,
} from './types';

/**
 * Returns all possible Chow pairs from hand that combine with `discardCode`.
 * Only valid when claiming from the immediately preceding player (上家).
 */
export function getValidChowCombos(hand: Tile[], discardCode: TileCode): [TileCode, TileCode][] {
  if (!isSuited(discardCode)) return [];
  const suit = getSuit(discardCode) as 'man' | 'pin' | 'sou';
  const rank = getRank(discardCode);
  const handCodes = new Set(hand.map((t) => t.code));
  const combos: [TileCode, TileCode][] = [];

  const candidates: [number, number][] = [
    [rank - 2, rank - 1],
    [rank - 1, rank + 1],
    [rank + 1, rank + 2],
  ];

  for (const [r1, r2] of candidates) {
    const c1 = makeSuitedCode(suit, r1);
    const c2 = makeSuitedCode(suit, r2);
    if (c1 && c2 && handCodes.has(c1) && handCodes.has(c2)) {
      combos.push([c1, c2]);
    }
  }

  return combos;
}

export function canPong(hand: Tile[], discardCode: TileCode): boolean {
  return hand.filter((t) => t.code === discardCode).length >= 2;
}

export function canExposedKong(hand: Tile[], discardCode: TileCode): boolean {
  return hand.filter((t) => t.code === discardCode).length >= 3;
}

export function getConcealedKongs(hand: Tile[]): TileCode[] {
  const counts = new Map<TileCode, number>();
  for (const t of hand) {
    counts.set(t.code, (counts.get(t.code) ?? 0) + 1);
  }
  const res: TileCode[] = [];
  for (const [code, cnt] of counts.entries()) {
    if (cnt === 4) res.push(code);
  }
  return res;
}

export function getAddedKongs(hand: Tile[], melds: Meld[]): TileCode[] {
  const handCodes = new Set(hand.map((t) => t.code));
  const res: TileCode[] = [];
  for (const m of melds) {
    if (m.type === 'pong' && handCodes.has(m.tiles[0].code)) {
      res.push(m.tiles[0].code);
    }
  }
  return res;
}

export function getClaimOptionsForPlayer(params: {
  playerSeat: number;
  discardSeat: number;
  discardTile: Tile;
  hand: Tile[];
  melds: Meld[];
  flowers: Tile[];
  seatWind: Wind;
  prevalentWind: Wind;
  settings: RoomSettings;
  wallRemaining: number;
  isRobbingKong?: boolean;
}): ClaimOption[] {
  const {
    playerSeat,
    discardSeat,
    discardTile,
    hand,
    melds,
    flowers,
    seatWind,
    prevalentWind,
    settings,
    wallRemaining,
    isRobbingKong,
  } = params;

  if (playerSeat === discardSeat) return [];

  const options: ClaimOption[] = [];

  // 1. Check Win (食糊)
  const winEval = evaluateWinningHand({
    concealedTiles: [...hand, discardTile],
    melds,
    flowers,
    winningTile: discardTile,
    isSelfDraw: false,
    isRobbingKong,
    isLastTile: wallRemaining === 0,
    seatWind,
    prevalentWind,
    enableFlowers: settings.enableFlowers,
    maxFan: settings.maxFan,
  });

  if (winEval.isWin && winEval.rawFan >= settings.minFan) {
    options.push({ type: 'win', winPreview: winEval });
  }

  // If robbing a kong, only Win is allowed
  if (isRobbingKong) return options;

  // 2. Check Exposed Kong (明槓) — only if wall has at least 1 replacement tile
  if (wallRemaining > 0 && canExposedKong(hand, discardTile.code)) {
    options.push({ type: 'kong' });
  }

  // 3. Check Pong (碰)
  if (canPong(hand, discardTile.code)) {
    options.push({ type: 'pong' });
  }

  // 4. Check Chow (上) — only if playerSeat is immediately after discardSeat
  const isNextPlayer = (discardSeat + 1) % 4 === playerSeat;
  if (isNextPlayer) {
    const combos = getValidChowCombos(hand, discardTile.code);
    if (combos.length > 0) {
      options.push({ type: 'chow', chowCombos: combos });
    }
  }

  return options;
}

export function getSelfActionsForPlayer(params: {
  hand: Tile[];
  melds: Meld[];
  flowers: Tile[];
  drawnTile: Tile | null;
  seatWind: Wind;
  prevalentWind: Wind;
  settings: RoomSettings;
  wallRemaining: number;
  isKongReplacement?: boolean;
  isFirstTurnDealer?: boolean;
}): SelfActionOption {
  const {
    hand,
    melds,
    flowers,
    drawnTile,
    seatWind,
    prevalentWind,
    settings,
    wallRemaining,
    isKongReplacement,
    isFirstTurnDealer,
  } = params;

  let canSelfWin = false;
  let selfWinPreview: WinBreakdown | undefined;

  if (drawnTile && hand.length % 3 === 2) {
    const winEval = evaluateWinningHand({
      concealedTiles: hand,
      melds,
      flowers,
      winningTile: drawnTile,
      isSelfDraw: true,
      isKongReplacement,
      isLastTile: wallRemaining === 0,
      isHeavenly: isFirstTurnDealer,
      seatWind,
      prevalentWind,
      enableFlowers: settings.enableFlowers,
      maxFan: settings.maxFan,
    });
    if (winEval.isWin && winEval.rawFan >= settings.minFan) {
      canSelfWin = true;
      selfWinPreview = winEval;
    }
  }

  const concealedKongs = wallRemaining > 0 ? getConcealedKongs(hand) : [];
  const addedKongs = wallRemaining > 0 ? getAddedKongs(hand, melds) : [];

  return {
    canSelfWin,
    selfWinPreview,
    concealedKongs,
    addedKongs,
  };
}

/**
 * Calculates Hong Kong Mahjong point transfers for a win.
 * - Self-draw (自摸): Each of the 3 other players pays `basePoints` (winner gets 3x basePoints).
 * - Discard win (出銃): The discarder pays `2 * basePoints` (classic HK full-liability / 包出銃).
 */
export function calculatePointDeltas(
  winnerSeat: number,
  loserSeat: number | undefined,
  basePoints: number
): [number, number, number, number] {
  const deltas: [number, number, number, number] = [0, 0, 0, 0];
  if (loserSeat === undefined) {
    // Self-draw
    for (let s = 0; s < 4; s++) {
      if (s === winnerSeat) {
        deltas[s] = basePoints * 3;
      } else {
        deltas[s] = -basePoints;
      }
    }
  } else {
    // Discard win
    const total = basePoints * 2;
    deltas[winnerSeat] = total;
    deltas[loserSeat] = -total;
  }
  return deltas;
}
