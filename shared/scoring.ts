import {
  DRAGON_CODES,
  getRank,
  getSuit,
  isHonor,
  isSuited,
  isTerminal,
  makeSuitedCode,
  ORPHAN_CODES,
  PLANT_CODES,
  SEASON_CODES,
  TILE_META,
  WIND_CODES,
  windToSeatNumber,
} from './tiles';
import { FanItem, Meld, Tile, TileCode, Wind, WinBreakdown } from './types';

export interface WinEvalContext {
  /** Concealed tiles in hand INCLUDING the winning tile */
  concealedTiles: Tile[];
  /** Open or concealed melds already declared */
  melds: Meld[];
  /** Flower tiles collected by this player */
  flowers: Tile[];
  /** The tile that completed the hand */
  winningTile: Tile;
  isSelfDraw: boolean;
  isKongReplacement?: boolean;
  isRobbingKong?: boolean;
  isLastTile?: boolean;
  isHeavenly?: boolean;
  isEarthly?: boolean;
  seatWind: Wind;
  prevalentWind: Wind;
  enableFlowers: boolean;
  maxFan: number;
}

interface ParsedSet {
  kind: 'chow' | 'pong' | 'kong';
  codes: TileCode[];
  concealed: boolean;
}

interface HandDecomposition {
  sets: ParsedSet[];
  pair: TileCode;
}

/**
 * Standard Hong Kong Mahjong base payout table by Fan (番).
 * Classic HK Old Style progression:
 * 0: 1, 1: 2, 2: 4, 3: 8, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96, 10+: 128
 */
export function fanToBasePoints(fan: number): number {
  const table: Record<number, number> = {
    0: 1,
    1: 2,
    2: 4,
    3: 8,
    4: 16,
    5: 24,
    6: 32,
    7: 48,
    8: 64,
    9: 96,
    10: 128,
    11: 192,
    12: 256,
    13: 384,
  };
  if (fan <= 0) return 1;
  if (fan >= 13) return 384;
  return table[fan] ?? 64;
}

function countCodes(codes: TileCode[]): Map<TileCode, number> {
  const map = new Map<TileCode, number>();
  for (const c of codes) {
    map.set(c, (map.get(c) ?? 0) + 1);
  }
  return map;
}

/**
 * Checks for Thirteen Orphans (十三么):
 * 13 distinct terminals & honours, plus 1 duplicate of any of the 13.
 */
function isThirteenOrphans(concealedCodes: TileCode[], melds: Meld[]): boolean {
  if (melds.length > 0 || concealedCodes.length !== 14) return false;
  const counts = countCodes(concealedCodes);
  if (counts.size !== 13) return false;
  for (const code of ORPHAN_CODES) {
    const c = counts.get(code) ?? 0;
    if (c < 1 || c > 2) return false;
  }
  return true;
}

/**
 * Checks for Nine Gates (九蓮寶燈):
 * Concealed pure single suit with 1112345678999 + any 1 extra tile of that suit.
 */
function isNineGates(concealedCodes: TileCode[], melds: Meld[]): boolean {
  if (melds.length > 0 || concealedCodes.length !== 14) return false;
  const firstSuit = getSuit(concealedCodes[0]);
  if (firstSuit !== 'man' && firstSuit !== 'pin' && firstSuit !== 'sou') return false;
  const rankCounts = new Array(10).fill(0);
  for (const code of concealedCodes) {
    if (getSuit(code) !== firstSuit) return false;
    rankCounts[getRank(code)]++;
  }
  const required = [0, 3, 1, 1, 1, 1, 1, 1, 1, 3];
  let extra = 0;
  for (let r = 1; r <= 9; r++) {
    if (rankCounts[r] < required[r]) return false;
    extra += rankCounts[r] - required[r];
  }
  return extra === 1;
}

/**
 * Recursively finds all valid standard decompositions (sets + 1 pair) of concealed tiles.
 */
function findDecompositions(
  concealedCodes: TileCode[],
  existingMelds: Meld[],
  winningCode: TileCode,
  isSelfDraw: boolean
): HandDecomposition[] {
  const neededSets = 4 - existingMelds.length;
  if (concealedCodes.length !== neededSets * 3 + 2) return [];

  const counts = countCodes(concealedCodes);
  const uniqueCodes = Array.from(counts.keys()).sort(
    (a, b) => TILE_META[a].sortOrder - TILE_META[b].sortOrder
  );

  const openParsedSets: ParsedSet[] = existingMelds.map((m) => ({
    kind: m.type === 'chow' ? 'chow' : m.type === 'pong' ? 'pong' : 'kong',
    codes: m.tiles.map((t) => t.code),
    concealed: m.type === 'kong_concealed',
  }));

  const results: HandDecomposition[] = [];
  const seenKeys = new Set<string>();

  function backtrackSets(remaining: Map<TileCode, number>, acc: ParsedSet[], pairCode: TileCode) {
    // Pick first tile with count > 0 in canonical order
    let firstCode: TileCode | null = null;
    for (const c of uniqueCodes) {
      if ((remaining.get(c) ?? 0) > 0) {
        firstCode = c;
        break;
      }
    }

    if (!firstCode) {
      const allSets = [...openParsedSets, ...acc];
      const key =
        pairCode +
        '|' +
        allSets
          .map((s) => `${s.kind}:${s.codes.join(',')}`)
          .sort()
          .join(';');
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        results.push({ sets: allSets, pair: pairCode });
      }
      return;
    }

    const cnt = remaining.get(firstCode) ?? 0;

    // Option 1: Try Pong (triplet)
    if (cnt >= 3) {
      remaining.set(firstCode, cnt - 3);
      // If won by discard on this triplet (and wasn't self-draw), mark concealed appropriately
      const isConcealedSet = isSelfDraw || firstCode !== winningCode;
      acc.push({
        kind: 'pong',
        codes: [firstCode, firstCode, firstCode],
        concealed: isConcealedSet,
      });
      backtrackSets(remaining, acc, pairCode);
      acc.pop();
      remaining.set(firstCode, cnt);
    }

    // Option 2: Try Chow (sequence) if suited
    if (isSuited(firstCode)) {
      const suit = getSuit(firstCode) as 'man' | 'pin' | 'sou';
      const rank = getRank(firstCode);
      if (rank <= 7) {
        const c2 = makeSuitedCode(suit, rank + 1)!;
        const c3 = makeSuitedCode(suit, rank + 2)!;
        const cnt2 = remaining.get(c2) ?? 0;
        const cnt3 = remaining.get(c3) ?? 0;
        if (cnt2 >= 1 && cnt3 >= 1) {
          remaining.set(firstCode, cnt - 1);
          remaining.set(c2, cnt2 - 1);
          remaining.set(c3, cnt3 - 1);
          acc.push({
            kind: 'chow',
            codes: [firstCode, c2, c3],
            concealed: true,
          });
          backtrackSets(remaining, acc, pairCode);
          acc.pop();
          remaining.set(firstCode, cnt);
          remaining.set(c2, cnt2);
          remaining.set(c3, cnt3);
        }
      }
    }
  }

  for (const pairCode of uniqueCodes) {
    const cnt = counts.get(pairCode) ?? 0;
    if (cnt >= 2) {
      counts.set(pairCode, cnt - 2);
      backtrackSets(counts, [], pairCode);
      counts.set(pairCode, cnt);
    }
  }

  return results;
}

function evaluateFlowers(flowers: Tile[], seatWind: Wind, enableFlowers: boolean): FanItem[] {
  if (!enableFlowers) return [];
  const items: FanItem[] = [];
  const codes = new Set(flowers.map((f) => f.code));

  if (codes.size === 0) {
    items.push({ id: 'no_flowers', zh: '無花', en: 'No Flowers', fan: 1 });
    return items;
  }

  if (codes.size === 8) {
    items.push({ id: 'all_eight_flowers', zh: '八仙過海', en: 'All 8 Flowers', fan: 8 });
    return items;
  }

  const hasAllSeasons = SEASON_CODES.every((c) => codes.has(c));
  const hasAllPlants = PLANT_CODES.every((c) => codes.has(c));

  if (hasAllSeasons) {
    items.push({ id: 'all_seasons', zh: '一台花 (四季)', en: 'All 4 Seasons', fan: 2 });
  }
  if (hasAllPlants) {
    items.push({ id: 'all_plants', zh: '一台花 (四君子)', en: 'All 4 Flowers', fan: 2 });
  }

  const seatNum = windToSeatNumber(seatWind);
  for (const f of flowers) {
    const meta = TILE_META[f.code];
    const inFullSeason = hasAllSeasons && SEASON_CODES.includes(f.code);
    const inFullPlant = hasAllPlants && PLANT_CODES.includes(f.code);
    if (!inFullSeason && !inFullPlant && meta.flowerSeatNumber === seatNum) {
      items.push({
        id: `seat_flower_${f.code}`,
        zh: `正花 (${meta.zh})`,
        en: `Seat Flower (${meta.en})`,
        fan: 1,
      });
    }
  }

  return items;
}

function scoreDecomposition(decomp: HandDecomposition, ctx: WinEvalContext): WinBreakdown {
  const items: FanItem[] = [];
  const allCodes: TileCode[] = [
    decomp.pair,
    decomp.pair,
    ...decomp.sets.flatMap((s) => s.codes),
  ];

  const suitsUsed = new Set<string>();
  let hasHonors = false;
  let allTerminalsOrHonors = true;
  let allTerminalsOnly = true;

  for (const c of allCodes) {
    if (isHonor(c)) {
      hasHonors = true;
      allTerminalsOnly = false;
    } else {
      suitsUsed.add(getSuit(c));
      if (!isTerminal(c)) {
        allTerminalsOrHonors = false;
        allTerminalsOnly = false;
      }
    }
  }

  const pongOrKongSets = decomp.sets.filter((s) => s.kind === 'pong' || s.kind === 'kong');
  const chowSets = decomp.sets.filter((s) => s.kind === 'chow');
  const kongSets = decomp.sets.filter((s) => s.kind === 'kong');

  const isAllPongs = pongOrKongSets.length === 4;
  const isAllChows = chowSets.length === 4;
  const isFullyConcealed = ctx.melds.every((m) => m.type === 'kong_concealed');

  // Count Winds and Dragons
  const windPongCount = pongOrKongSets.filter((s) => WIND_CODES.has(s.codes[0])).length;
  const pairIsWind = WIND_CODES.has(decomp.pair);
  const dragonPongCount = pongOrKongSets.filter((s) => DRAGON_CODES.has(s.codes[0])).length;
  const pairIsDragon = DRAGON_CODES.has(decomp.pair);

  // --- Limit Hands (例牌 / 滿糊) ---
  if (ctx.isHeavenly) {
    items.push({ id: 'heavenly', zh: '天糊', en: 'Heavenly Hand', fan: ctx.maxFan });
  } else if (ctx.isEarthly) {
    items.push({ id: 'earthly', zh: '地糊', en: 'Earthly Hand', fan: ctx.maxFan });
  }

  const isBigFourWinds = windPongCount === 4;
  const isSmallFourWinds = windPongCount === 3 && pairIsWind;
  const isBigThreeDragons = dragonPongCount === 3;
  const isSmallThreeDragons = dragonPongCount === 2 && pairIsDragon;
  const isAllHonors = suitsUsed.size === 0 && hasHonors;
  const isAllTerminals = allTerminalsOnly && !hasHonors;
  const isFourKongs = kongSets.length === 4;
  const isFourConcealedPongs =
    isAllPongs && isFullyConcealed && pongOrKongSets.every((s) => s.concealed);

  if (isBigFourWinds) {
    items.push({ id: 'big_four_winds', zh: '大四喜', en: 'Big Four Winds', fan: 13 });
  } else if (isSmallFourWinds) {
    items.push({ id: 'small_four_winds', zh: '小四喜', en: 'Small Four Winds', fan: 6 });
  }

  if (isBigThreeDragons) {
    items.push({ id: 'big_three_dragons', zh: '大三元', en: 'Big Three Dragons', fan: 8 });
  } else if (isSmallThreeDragons) {
    items.push({ id: 'small_three_dragons', zh: '小三元', en: 'Small Three Dragons', fan: 5 });
  }

  if (isAllHonors) {
    items.push({ id: 'all_honors', zh: '字一色', en: 'All Honours', fan: 10 });
  } else if (isAllTerminals) {
    items.push({ id: 'all_terminals', zh: '清么九', en: 'All Terminals', fan: 10 });
  } else if (allTerminalsOrHonors && isAllPongs) {
    items.push({ id: 'mixed_terminals', zh: '花么九', en: 'Mixed Terminals & Honours', fan: 4 });
  }

  if (isFourKongs) {
    items.push({ id: 'four_kongs', zh: '十八羅漢', en: 'Four Kongs', fan: 13 });
  }

  if (isFourConcealedPongs) {
    items.push({ id: 'four_concealed_pongs', zh: '坎坎糊', en: 'Four Concealed Pongs', fan: 8 });
  }

  // --- Suit Patterns ---
  if (!isAllHonors) {
    if (suitsUsed.size === 1 && !hasHonors) {
      items.push({ id: 'pure_one_suit', zh: '清一色', en: 'Pure One Suit', fan: 7 });
    } else if (suitsUsed.size === 1 && hasHonors) {
      items.push({ id: 'mixed_one_suit', zh: '混一色', en: 'Half Flush', fan: 3 });
    }
  }

  // --- Structure Patterns ---
  if (isAllPongs && !isFourConcealedPongs && !isAllTerminals && !isAllHonors) {
    items.push({ id: 'all_pongs', zh: '對對糊', en: 'All Pongs', fan: 3 });
  } else if (isAllChows && !hasHonors) {
    items.push({ id: 'all_chows', zh: '平糊', en: 'All Chows', fan: 1 });
  }

  // --- Individual Honour Pongs (skip if already counted in Big/Small Dragons or Big Four Winds) ---
  if (!isBigThreeDragons && !isSmallThreeDragons) {
    for (const s of pongOrKongSets) {
      const c = s.codes[0];
      if (DRAGON_CODES.has(c)) {
        const meta = TILE_META[c];
        items.push({
          id: `dragon_${c}`,
          zh: `番子 (${meta.zh})`,
          en: `${meta.en} Pong`,
          fan: 1,
        });
      }
    }
  }

  if (!isBigFourWinds && !isSmallFourWinds) {
    for (const s of pongOrKongSets) {
      const c = s.codes[0];
      if (c === ctx.prevalentWind) {
        items.push({
          id: 'prevalent_wind',
          zh: `圈風 (${TILE_META[c].zh})`,
          en: `Prevalent Wind (${TILE_META[c].en})`,
          fan: 1,
        });
      }
      if (c === ctx.seatWind) {
        items.push({
          id: 'seat_wind',
          zh: `門風 (${TILE_META[c].zh})`,
          en: `Seat Wind (${TILE_META[c].en})`,
          fan: 1,
        });
      }
    }
  }

  // --- Concealed & Situational Fan ---
  if (isFullyConcealed && !isFourConcealedPongs) {
    items.push({ id: 'concealed_hand', zh: '門前清', en: 'Concealed Hand', fan: 1 });
  }
  if (ctx.isSelfDraw) {
    items.push({ id: 'self_draw', zh: '自摸', en: 'Self-Draw', fan: 1 });
  }
  if (ctx.isKongReplacement) {
    items.push({ id: 'kong_bloom', zh: '槓上開花', en: 'Win on Kong Draw', fan: 1 });
  }
  if (ctx.isRobbingKong) {
    items.push({ id: 'robbing_kong', zh: '搶槓', en: 'Robbing the Kong', fan: 1 });
  }
  if (ctx.isLastTile) {
    items.push({ id: 'last_tile', zh: '海底撈月', en: 'Last Tile Win', fan: 1 });
  }

  // --- Flowers ---
  items.push(...evaluateFlowers(ctx.flowers, ctx.seatWind, ctx.enableFlowers));

  const rawFan = items.reduce((sum, item) => sum + item.fan, 0);
  const cappedFan = Math.min(rawFan, ctx.maxFan);

  return {
    isWin: true,
    fanItems: items,
    rawFan,
    cappedFan,
    basePoints: fanToBasePoints(cappedFan),
    isLimit: rawFan >= ctx.maxFan,
  };
}

/**
 * Evaluates whether a hand is a valid winning hand in Hong Kong Mahjong
 * and returns the highest-scoring Fan breakdown.
 */
export function evaluateWinningHand(ctx: WinEvalContext): WinBreakdown {
  const concealedCodes = ctx.concealedTiles.map((t) => t.code);

  // Special Limit Hand 1: Thirteen Orphans (十三么)
  if (isThirteenOrphans(concealedCodes, ctx.melds)) {
    const items: FanItem[] = [
      { id: 'thirteen_orphans', zh: '十三么', en: 'Thirteen Orphans', fan: 13 },
    ];
    const cappedFan = Math.min(13, ctx.maxFan);
    return {
      isWin: true,
      fanItems: items,
      rawFan: 13,
      cappedFan,
      basePoints: fanToBasePoints(cappedFan),
      isLimit: true,
    };
  }

  // Special Limit Hand 2: Nine Gates (九蓮寶燈)
  if (isNineGates(concealedCodes, ctx.melds)) {
    const items: FanItem[] = [
      { id: 'nine_gates', zh: '九蓮寶燈', en: 'Nine Gates', fan: 10 },
    ];
    const cappedFan = Math.min(10, ctx.maxFan);
    return {
      isWin: true,
      fanItems: items,
      rawFan: 10,
      cappedFan,
      basePoints: fanToBasePoints(cappedFan),
      isLimit: true,
    };
  }

  const decompositions = findDecompositions(
    concealedCodes,
    ctx.melds,
    ctx.winningTile.code,
    ctx.isSelfDraw
  );

  if (decompositions.length === 0) {
    return {
      isWin: false,
      fanItems: [],
      rawFan: 0,
      cappedFan: 0,
      basePoints: 0,
      isLimit: false,
    };
  }

  let best: WinBreakdown | null = null;
  for (const decomp of decompositions) {
    const score = scoreDecomposition(decomp, ctx);
    if (!best || score.rawFan > best.rawFan) {
      best = score;
    }
  }

  return best!;
}
