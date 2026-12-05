import { getRank, getSuit, isHonor, isSuited, makeSuitedCode } from '../shared/tiles';
import { ClaimOption, ClaimType, Meld, Tile, TileCode, Wind } from '../shared/types';

/**
 * Evaluates how useful each tile in the bot's hand is,
 * favoring pairs, triplets, sequences, and a dominant suit (for 混一色/清一色 in 3-fan HK Mahjong).
 */
export function chooseBotDiscard(
  hand: Tile[],
  melds: Meld[],
  seatWind: Wind,
  prevalentWind: Wind
): Tile {
  const counts = new Map<TileCode, number>();
  const suitCounts: Record<'man' | 'pin' | 'sou', number> = { man: 0, pin: 0, sou: 0 };

  for (const t of hand) {
    counts.set(t.code, (counts.get(t.code) ?? 0) + 1);
    const s = getSuit(t.code);
    if (s === 'man' || s === 'pin' || s === 'sou') suitCounts[s]++;
  }
  for (const m of melds) {
    const s = getSuit(m.tiles[0].code);
    if (s === 'man' || s === 'pin' || s === 'sou') suitCounts[s] += 3;
  }

  // Find dominant suit
  let dominantSuit: 'man' | 'pin' | 'sou' = 'man';
  if (suitCounts.pin > suitCounts[dominantSuit]) dominantSuit = 'pin';
  if (suitCounts.sou > suitCounts[dominantSuit]) dominantSuit = 'sou';
  const chasingFlush = suitCounts[dominantSuit] >= 7;

  let worstTile = hand[0];
  let worstScore = Infinity;

  for (const tile of hand) {
    const code = tile.code;
    const cnt = counts.get(code) ?? 1;
    let score = 0;

    // Triplet / Pair value
    if (cnt >= 3) score += 45;
    else if (cnt === 2) score += 22;

    if (isHonor(code)) {
      const isDragon = code === 'C' || code === 'F' || code === 'B';
      const isUsefulWind = code === seatWind || code === prevalentWind;
      if (isDragon || isUsefulWind) {
        score += cnt >= 2 ? 20 : 6;
      } else {
        // Non-scoring wind
        score += cnt >= 2 ? 4 : -8;
      }
      if (chasingFlush && (isDragon || isUsefulWind || cnt >= 2)) {
        score += 8;
      }
    } else if (isSuited(code)) {
      const suit = getSuit(code) as 'man' | 'pin' | 'sou';
      const rank = getRank(code);

      // Adjacency check for potential chows
      const m2 = makeSuitedCode(suit, rank - 2);
      const m1 = makeSuitedCode(suit, rank - 1);
      const p1 = makeSuitedCode(suit, rank + 1);
      const p2 = makeSuitedCode(suit, rank + 2);

      if (m1 && counts.has(m1)) score += 14;
      if (p1 && counts.has(p1)) score += 14;
      if (m2 && counts.has(m2)) score += 6;
      if (p2 && counts.has(p2)) score += 6;
      if (m1 && p1 && counts.has(m1) && counts.has(p1)) score += 18;

      // Middle tiles (3-7) are more flexible than terminals (1, 9)
      if (rank >= 3 && rank <= 7) score += 5;
      else if (rank === 2 || rank === 8) score += 2;

      // Flush bonus / penalty
      if (chasingFlush) {
        if (suit === dominantSuit) score += 16;
        else score -= 18;
      }
    }

    // Slight randomness to avoid robotic ties
    score += Math.random() * 1.5;

    if (score < worstScore) {
      worstScore = score;
      worstTile = tile;
    }
  }

  return worstTile;
}

/**
 * Decides what claim a bot should make on a discarded tile.
 */
export function chooseBotClaim(
  options: ClaimOption[],
  discardCode: TileCode,
  hand: Tile[],
  melds: Meld[],
  seatWind: Wind,
  prevalentWind: Wind,
  minFan: number
): { type: ClaimType; chowCombo?: [TileCode, TileCode] } {
  // 1. Always Win if eligible!
  if (options.some((o) => o.type === 'win')) {
    return { type: 'win' };
  }

  // 2. Exposed Kong is usually good if it's a scoring honor or fits dominant suit
  if (options.some((o) => o.type === 'kong')) {
    return { type: 'kong' };
  }

  // Determine dominant suit
  const suitCounts: Record<'man' | 'pin' | 'sou', number> = { man: 0, pin: 0, sou: 0 };
  for (const t of hand) {
    const s = getSuit(t.code);
    if (s === 'man' || s === 'pin' || s === 'sou') suitCounts[s]++;
  }
  for (const m of melds) {
    const s = getSuit(m.tiles[0].code);
    if (s === 'man' || s === 'pin' || s === 'sou') suitCounts[s] += 3;
  }
  let dominantSuit: 'man' | 'pin' | 'sou' = 'man';
  if (suitCounts.pin > suitCounts[dominantSuit]) dominantSuit = 'pin';
  if (suitCounts.sou > suitCounts[dominantSuit]) dominantSuit = 'sou';

  // 3. Pong: always pong dragons or seat/prevalent winds; pong suited tiles if chasing all-pongs or flush
  if (options.some((o) => o.type === 'pong')) {
    const isDragon = discardCode === 'C' || discardCode === 'F' || discardCode === 'B';
    const isUsefulWind = discardCode === seatWind || discardCode === prevalentWind;
    const isDominant = getSuit(discardCode) === dominantSuit && suitCounts[dominantSuit] >= 5;
    const hasOnlyPongs = melds.every((m) => m.type !== 'chow');

    if (isDragon || isUsefulWind || isDominant || (hasOnlyPongs && melds.length >= 1)) {
      return { type: 'pong' };
    }
  }

  // 4. Chow: be cautious in 3-fan HK Mahjong so we don't ruin All Pongs or Concealed Hand
  const chowOpt = options.find((o) => o.type === 'chow');
  if (chowOpt && chowOpt.chowCombos && chowOpt.chowCombos.length > 0) {
    const isDominant = getSuit(discardCode) === dominantSuit && suitCounts[dominantSuit] >= 7;
    if (minFan === 0 || isDominant) {
      return { type: 'chow', chowCombo: chowOpt.chowCombos[0] };
    }
  }

  return { type: 'pass' };
}
