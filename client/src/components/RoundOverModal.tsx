import React from 'react';
import { Trophy, Sparkles, ArrowRight } from 'lucide-react';
import { GameStateSnapshot } from '@shared/types';
import { MahjongTile } from './MahjongTile';

interface RoundOverModalProps {
  state: GameStateSnapshot;
  showLabels: boolean;
  onNextRound: () => void;
}

export const RoundOverModal: React.FC<RoundOverModalProps> = ({
  state,
  showLabels,
  onNextRound,
}) => {
  const result = state.roundResult;
  if (!result) return null;

  const isWin = result.type === 'win' && result.winnerSeat !== undefined;
  const winner = isWin ? state.players[result.winnerSeat!] : null;
  const loser = result.loserSeat !== undefined ? state.players[result.loserSeat] : null;
  const breakdown = result.breakdown;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-gradient-to-b from-[#0d4634] to-[#07291e] border-2 border-amber-400/60 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-pop-in p-5 sm:p-6">
        {/* Header */}
        <div className="text-center mb-5">
          {isWin ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-semibold mb-2">
                <Trophy className="w-3.5 h-3.5" />
                {result.isSelfDraw ? '自摸食糊' : `${loser?.name} 出銃`}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black font-serif-tc text-amber-200">
                {winner?.name} 食糊！
              </h2>
              {breakdown && (
                <div className="mt-1 text-lg font-bold text-amber-400">
                  {breakdown.cappedFan} 番 {breakdown.isLimit ? '（滿糊！）' : ''} · {breakdown.basePoints} 底分
                </div>
              )}
            </>
          ) : (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                和局
              </div>
              <h2 className="text-2xl sm:text-3xl font-black font-serif-tc text-amber-100">
                流局 · 牌牆已摸完
              </h2>
              <p className="text-sm text-emerald-200/80 mt-1">
                本局無人食糊，莊家連莊。
              </p>
            </>
          )}
        </div>

        {/* Winning Hand Display */}
        {isWin && winner && (
          <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-xl p-3.5 mb-4">
            <div className="text-xs text-emerald-300/80 mb-2 font-medium">
              食糊牌型（{winner.name}）
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-0.5">
                {result.hands[winner.seat].map((tile) => (
                  <MahjongTile
                    key={tile.id}
                    code={tile.code}
                    size="sm"
                    highlighted={tile.id === result.winningTile?.id}
                    showLabel={showLabels}
                  />
                ))}
              </div>
              {winner.melds.map((meld, mIdx) => (
                <div
                  key={mIdx}
                  className="flex gap-0.5 pl-2 border-l border-emerald-700/60"
                >
                  {meld.tiles.map((t) => (
                    <MahjongTile key={t.id} code={t.code} size="sm" showLabel={showLabels} />
                  ))}
                </div>
              ))}
              {winner.flowers.length > 0 && (
                <div className="flex gap-0.5 pl-2 border-l border-amber-500/40">
                  {winner.flowers.map((f) => (
                    <MahjongTile key={f.id} code={f.code} size="xs" showLabel={showLabels} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Fan Breakdown */}
        {isWin && breakdown && (
          <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-xl p-3.5 mb-4">
            <div className="text-xs text-amber-300/90 font-semibold tracking-wider mb-2">
              番數明細
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {breakdown.fanItems.map((item, i) => (
                <div
                  key={`${item.id}-${i}`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-900/45 text-xs"
                >
                  <span className="font-serif-tc font-bold text-amber-100">{item.zh}</span>
                  <span className="font-bold text-amber-300">+{item.fan} 番</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Scoreboard */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
          {state.players.map((p, seat) => {
            if (!p) return null;
            const delta = result.pointDeltas[seat];
            return (
              <div
                key={p.id}
                className={`rounded-xl p-2.5 border text-center ${
                  seat === result.winnerSeat
                    ? 'bg-amber-500/15 border-amber-400/50'
                    : 'bg-emerald-950/50 border-emerald-800/50'
                }`}
              >
                <div className="text-xs text-emerald-200/80 truncate">{p.name}</div>
                <div className="text-lg font-bold text-amber-50">{p.points} 分</div>
                <div
                  className={`text-xs font-bold ${
                    delta > 0
                      ? 'text-emerald-400'
                      : delta < 0
                        ? 'text-rose-400'
                        : 'text-emerald-300/60'
                  }`}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </div>
              </div>
            );
          })}
        </div>

        {/* Next Round Button */}
        <button
          onClick={onNextRound}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-emerald-950 font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
        >
          開始下一局
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
