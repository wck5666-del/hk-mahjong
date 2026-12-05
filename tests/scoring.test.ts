import { describe, expect, it } from 'vitest';
import { evaluateWinningHand } from '../shared/scoring';
import { Tile, TileCode } from '../shared/types';

function makeTiles(codes: TileCode[]): Tile[] {
  return codes.map((code, i) => ({ id: `${code}-${i}`, code }));
}

describe('Hong Kong Mahjong Scoring Engine', () => {
  it('scores Pure One Suit (清一色) + All Chows (平糊) + Concealed + No Flowers', () => {
    const hand = makeTiles([
      '1m', '2m', '3m',
      '2m', '3m', '4m',
      '5m', '6m', '7m',
      '7m', '8m', '9m',
      '5m', '5m',
    ]);
    const res = evaluateWinningHand({
      concealedTiles: hand,
      melds: [],
      flowers: [],
      winningTile: hand[hand.length - 1],
      isSelfDraw: false,
      seatWind: 'E',
      prevalentWind: 'E',
      enableFlowers: true,
      maxFan: 10,
    });
    expect(res.isWin).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'pure_one_suit')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'all_chows')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'concealed_hand')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'no_flowers')).toBe(true);
    expect(res.rawFan).toBe(10); // 7 + 1 + 1 + 1
  });

  it('scores Half Flush (混一色) + All Pongs (對對糊) + Red Dragon (中) + Seat Wind (東)', () => {
    const hand = makeTiles([
      '2p', '2p', '2p',
      '5p', '5p', '5p',
      'C', 'C', 'C',
      'E', 'E', 'E',
      '9p', '9p',
    ]);
    const res = evaluateWinningHand({
      concealedTiles: hand,
      melds: [],
      flowers: makeTiles(['f1']), // Spring = Seat 1 (East) -> 正花 +1
      winningTile: hand[13],
      isSelfDraw: true,
      seatWind: 'E',
      prevalentWind: 'S',
      enableFlowers: true,
      maxFan: 8,
    });
    expect(res.isWin).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'mixed_one_suit')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'four_concealed_pongs')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'dragon_C')).toBe(true);
    expect(res.fanItems.some((f) => f.id === 'seat_wind')).toBe(true);
    expect(res.cappedFan).toBe(8);
    expect(res.isLimit).toBe(true);
  });

  it('detects Thirteen Orphans (十三么)', () => {
    const hand = makeTiles([
      '1m', '9m', '1p', '9p', '1s', '9s',
      'E', 'S', 'W', 'N', 'C', 'F', 'B',
      'C',
    ]);
    const res = evaluateWinningHand({
      concealedTiles: hand,
      melds: [],
      flowers: [],
      winningTile: hand[13],
      isSelfDraw: false,
      seatWind: 'S',
      prevalentWind: 'E',
      enableFlowers: true,
      maxFan: 8,
    });
    expect(res.isWin).toBe(true);
    expect(res.fanItems[0].id).toBe('thirteen_orphans');
    expect(res.rawFan).toBe(13);
    expect(res.cappedFan).toBe(8);
  });

  it('rejects a non-winning hand', () => {
    const hand = makeTiles([
      '1m', '2m', '4m',
      '5p', '7p', '9p',
      '1s', '3s', '5s',
      'E', 'S', 'W', 'N', 'C',
    ]);
    const res = evaluateWinningHand({
      concealedTiles: hand,
      melds: [],
      flowers: [],
      winningTile: hand[13],
      isSelfDraw: false,
      seatWind: 'E',
      prevalentWind: 'E',
      enableFlowers: true,
      maxFan: 8,
    });
    expect(res.isWin).toBe(false);
  });
});
