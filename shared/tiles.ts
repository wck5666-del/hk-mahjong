import { Suit, Tile, TileCode, Wind } from './types';

export const WINDS: Wind[] = ['E', 'S', 'W', 'N'];

export const WIND_LABELS: Record<Wind, { zh: string; en: string }> = {
  E: { zh: '東', en: 'East' },
  S: { zh: '南', en: 'South' },
  W: { zh: '西', en: 'West' },
  N: { zh: '北', en: 'North' },
};

export const ALL_PLAYABLE_CODES: TileCode[] = [
  '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m',
  '1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p',
  '1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s',
  'E', 'S', 'W', 'N',
  'C', 'F', 'B',
];

export const FLOWER_CODES: TileCode[] = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'];

export const SEASON_CODES: TileCode[] = ['f1', 'f2', 'f3', 'f4'];
export const PLANT_CODES: TileCode[] = ['f5', 'f6', 'f7', 'f8'];

export const TERMINAL_CODES: Set<TileCode> = new Set(['1m', '9m', '1p', '9p', '1s', '9s']);
export const HONOR_CODES: Set<TileCode> = new Set(['E', 'S', 'W', 'N', 'C', 'F', 'B']);
export const DRAGON_CODES: Set<TileCode> = new Set(['C', 'F', 'B']);
export const WIND_CODES: Set<TileCode> = new Set(['E', 'S', 'W', 'N']);
export const ORPHAN_CODES: Set<TileCode> = new Set([
  '1m', '9m', '1p', '9p', '1s', '9s', 'E', 'S', 'W', 'N', 'C', 'F', 'B',
]);

export interface TileMeta {
  code: TileCode;
  suit: Suit;
  rank: number; // 1-9 for suited, 1-4 for wind, 1-3 for dragon, 1-8 for flower
  zh: string;
  en: string;
  shortEn: string;
  sortOrder: number;
  /** For flowers/seasons: 1=East, 2=South, 3=West, 4=North */
  flowerSeatNumber?: 1 | 2 | 3 | 4;
}

const ZH_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function buildTileMetaMap(): Record<TileCode, TileMeta> {
  const map = {} as Record<TileCode, TileMeta>;
  let order = 0;

  for (let i = 1; i <= 9; i++) {
    const code = `${i}m` as TileCode;
    map[code] = {
      code,
      suit: 'man',
      rank: i,
      zh: `${ZH_NUMS[i]}萬`,
      en: `${i} Character`,
      shortEn: `${i}M`,
      sortOrder: order++,
    };
  }
  for (let i = 1; i <= 9; i++) {
    const code = `${i}p` as TileCode;
    map[code] = {
      code,
      suit: 'pin',
      rank: i,
      zh: `${ZH_NUMS[i]}筒`,
      en: `${i} Circle`,
      shortEn: `${i}P`,
      sortOrder: order++,
    };
  }
  for (let i = 1; i <= 9; i++) {
    const code = `${i}s` as TileCode;
    map[code] = {
      code,
      suit: 'sou',
      rank: i,
      zh: `${ZH_NUMS[i]}索`,
      en: `${i} Bamboo`,
      shortEn: `${i}S`,
      sortOrder: order++,
    };
  }

  const windDefs: [TileCode, number, string, string, string][] = [
    ['E', 1, '東', 'East Wind', 'E'],
    ['S', 2, '南', 'South Wind', 'S'],
    ['W', 3, '西', 'West Wind', 'W'],
    ['N', 4, '北', 'North Wind', 'N'],
  ];
  for (const [code, rank, zh, en, shortEn] of windDefs) {
    map[code] = { code, suit: 'wind', rank, zh, en, shortEn, sortOrder: order++ };
  }

  const dragonDefs: [TileCode, number, string, string, string][] = [
    ['C', 1, '中', 'Red Dragon', 'R'],
    ['F', 2, '發', 'Green Dragon', 'G'],
    ['B', 3, '白', 'White Dragon', 'W'],
  ];
  for (const [code, rank, zh, en, shortEn] of dragonDefs) {
    map[code] = { code, suit: 'dragon', rank, zh, en, shortEn, sortOrder: order++ };
  }

  const flowerDefs: [TileCode, number, string, string, string, 1 | 2 | 3 | 4][] = [
    ['f1', 1, '春', 'Spring', '1S', 1],
    ['f2', 2, '夏', 'Summer', '2S', 2],
    ['f3', 3, '秋', 'Autumn', '3S', 3],
    ['f4', 4, '冬', 'Winter', '4S', 4],
    ['f5', 5, '梅', 'Plum', '1F', 1],
    ['f6', 6, '蘭', 'Orchid', '2F', 2],
    ['f7', 7, '菊', 'Chrysanthemum', '3F', 3],
    ['f8', 8, '竹', 'Bamboo', '4F', 4],
  ];
  for (const [code, rank, zh, en, shortEn, flowerSeatNumber] of flowerDefs) {
    map[code] = {
      code,
      suit: 'flower',
      rank,
      zh,
      en,
      shortEn,
      sortOrder: order++,
      flowerSeatNumber,
    };
  }

  return map;
}

export const TILE_META: Record<TileCode, TileMeta> = buildTileMetaMap();

export function isFlower(code: TileCode): boolean {
  return TILE_META[code].suit === 'flower';
}

export function isHonor(code: TileCode): boolean {
  return HONOR_CODES.has(code);
}

export function isTerminal(code: TileCode): boolean {
  return TERMINAL_CODES.has(code);
}

export function isSuited(code: TileCode): boolean {
  const s = TILE_META[code].suit;
  return s === 'man' || s === 'pin' || s === 'sou';
}

export function getSuit(code: TileCode): Suit {
  return TILE_META[code].suit;
}

export function getRank(code: TileCode): number {
  return TILE_META[code].rank;
}

export function makeSuitedCode(suit: 'man' | 'pin' | 'sou', rank: number): TileCode | null {
  if (rank < 1 || rank > 9) return null;
  const suffix = suit === 'man' ? 'm' : suit === 'pin' ? 'p' : 's';
  return `${rank}${suffix}` as TileCode;
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const diff = TILE_META[a.code].sortOrder - TILE_META[b.code].sortOrder;
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}

export function createDeck(enableFlowers: boolean): Tile[] {
  const deck: Tile[] = [];
  for (const code of ALL_PLAYABLE_CODES) {
    for (let copy = 0; copy < 4; copy++) {
      deck.push({ id: `${code}-${copy}`, code });
    }
  }
  if (enableFlowers) {
    for (const code of FLOWER_CODES) {
      deck.push({ id: `${code}-0`, code });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Tile[]): Tile[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function windToSeatNumber(wind: Wind): 1 | 2 | 3 | 4 {
  switch (wind) {
    case 'E': return 1;
    case 'S': return 2;
    case 'W': return 3;
    case 'N': return 4;
  }
}
