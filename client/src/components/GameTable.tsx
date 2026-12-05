import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Clock,
  Copy,
  LogOut,
  MessageSquare,
  Send,
  Tag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TILE_META, WIND_LABELS } from '@shared/tiles';
import {
  ChatMessage,
  ClaimType,
  GameStateSnapshot,
  PlayerPublicState,
  TileCode,
} from '@shared/types';
import { FanGuideModal } from './FanGuideModal';
import { MahjongTile } from './MahjongTile';
import { RoundOverModal } from './RoundOverModal';

interface GameTableProps {
  state: GameStateSnapshot;
  chatMessages: ChatMessage[];
  showLabels: boolean;
  muted: boolean;
  onToggleLabels: () => void;
  onToggleMute: () => void;
  onDiscard: (tileId: string) => void;
  onClaim: (type: ClaimType, chowCombo?: [TileCode, TileCode]) => void;
  onSelfAction: (type: 'self_win' | 'kong_concealed' | 'kong_added', tileCode?: TileCode) => void;
  onNextRound: () => void;
  onSendChat: (text: string) => void;
  onLeaveRoom: () => void;
}

const QUICK_EMOTES = ['碰！', '食糊啦！', '好牌！', '快啲啦！', '多謝出銃 😆', '好彩！'];

export const GameTable: React.FC<GameTableProps> = ({
  state,
  chatMessages,
  showLabels,
  muted,
  onToggleLabels,
  onToggleMute,
  onDiscard,
  onClaim,
  onSelfAction,
  onNextRound,
  onSendChat,
  onLeaveRoom,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [chowPickerOpen, setChowPickerOpen] = useState(false);
  const [fanGuideOpen, setFanGuideOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!state.turnDeadline) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((state.turnDeadline! - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [state.turnDeadline]);

  const mySeat = state.mySeat;
  const rightSeat = (mySeat + 1) % 4;
  const topSeat = (mySeat + 2) % 4;
  const leftSeat = (mySeat + 3) % 4;

  const me = state.players[mySeat]!;
  const rightPlayer = state.players[rightSeat]!;
  const topPlayer = state.players[topSeat]!;
  const leftPlayer = state.players[leftSeat]!;

  const isMyTurn = state.phase === 'playing_turn' && state.currentTurnSeat === mySeat;
  const canClaim =
    state.phase === 'waiting_claims' &&
    state.myClaimOptions.length > 0 &&
    !state.hasSubmittedClaim;

  useEffect(() => {
    setSelectedTileId(null);
    setChowPickerOpen(false);
  }, [state.currentTurnSeat, state.phase, state.roundNumber]);

  const handleTileClick = (tileId: string) => {
    if (!isMyTurn) return;
    if (selectedTileId === tileId) {
      onDiscard(tileId);
      setSelectedTileId(null);
    } else {
      setSelectedTileId(tileId);
    }
  };

  const handleCopyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedRoom(true);
    setTimeout(() => setCopiedRoom(false), 1600);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  const renderSeatBadge = (p: PlayerPublicState, active: boolean) => {
    const isDealer = p.seat === state.dealerSeat;
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border shadow-md transition ${
          active
            ? 'bg-amber-500/25 border-amber-400 text-amber-100 ring-2 ring-amber-400/40'
            : 'bg-emerald-950/85 border-emerald-700/70 text-emerald-100'
        }`}
      >
        <span className="font-serif-tc font-black text-amber-300 text-sm">
          {WIND_LABELS[p.seatWind].zh}
        </span>
        {isDealer && (
          <span className="px-1 rounded bg-red-600 text-[10px] font-bold text-white">莊</span>
        )}
        <span className="font-semibold max-w-[90px] truncate">{p.name}</span>
        {p.isBot && <Bot className="w-3 h-3 text-cyan-300 shrink-0" />}
        <span className="font-mono text-amber-300 font-bold ml-1">{p.points}</span>
      </div>
    );
  };

  const renderMeldsAndFlowers = (p: PlayerPublicState, compact = false) => {
    if (p.melds.length === 0 && p.flowers.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {p.melds.map((m, idx) => (
          <div
            key={idx}
            className="flex gap-0.5 bg-emerald-950/50 p-0.5 rounded border border-emerald-700/40"
          >
            {m.tiles.map((t, tIdx) => (
              <MahjongTile
                key={t.id}
                code={t.code}
                faceDown={m.type === 'kong_concealed' && (tIdx === 0 || tIdx === 3)}
                size={compact ? 'xs' : 'sm'}
                showLabel={showLabels}
              />
            ))}
          </div>
        ))}
        {p.flowers.length > 0 && (
          <div className="flex gap-0.5 bg-amber-950/40 p-0.5 rounded border border-amber-500/30">
            {p.flowers.map((f) => (
              <MahjongTile key={f.id} code={f.code} size="xs" showLabel={showLabels} />
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderDiscardRiver = (p: PlayerPublicState) => (
    <div className="flex flex-wrap gap-0.5 max-w-[230px] sm:max-w-[270px]">
      {p.discards.map((t) => {
        const isLatest =
          state.lastDiscard?.tile.id === t.id && state.lastDiscard?.fromSeat === p.seat;
        return (
          <MahjongTile
            key={t.id}
            code={t.code}
            size="xs"
            highlighted={isLatest}
            showLabel={false}
          />
        );
      })}
    </div>
  );

  const chowOption = state.myClaimOptions.find((o) => o.type === 'chow');
  const winOption = state.myClaimOptions.find((o) => o.type === 'win');

  return (
    <div className="min-h-screen wood-rail flex flex-col p-1.5 sm:p-3">
      {/* 頂部工具列 */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-serif-tc font-black text-amber-300 text-base">香港麻雀</span>
          <button
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-amber-500/30 text-amber-200 font-mono transition cursor-pointer"
            title="複製邀請連結"
          >
            <Copy className="w-3 h-3" />
            {copiedRoom ? '已複製連結！' : `房號 ${state.roomCode}`}
          </button>
          <span className="hidden sm:inline-block px-2 py-1 rounded-lg bg-emerald-950/60 text-emerald-200/80">
            {state.settings.minFan}番起糊 · {state.settings.maxFan}番上限
            {state.settings.turnTimeLimitSec > 0 ? ` · ${state.settings.turnTimeLimitSec}秒限時` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleLabels}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              showLabels
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-emerald-950/70 border-emerald-800 text-emerald-200 hover:bg-emerald-900'
            }`}
            title="開關牌面文字提示"
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">牌名提示</span>
          </button>

          <button
            onClick={() => setFanGuideOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-800 text-emerald-200 transition cursor-pointer"
            title="查看香港麻雀番數表"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">番數表</span>
          </button>

          <button
            onClick={() => setChatOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-800 text-emerald-200 transition cursor-pointer relative"
            title="開啟牌局傾計"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">傾計</span>
            {chatMessages.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            onClick={onToggleMute}
            className="p-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-800 text-emerald-200 transition cursor-pointer"
            title={muted ? '開啟音效' : '靜音'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onLeaveRoom}
            className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-700/50 text-rose-200 transition cursor-pointer"
            title="離開牌枱"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 綠色麻雀枱主區 */}
      <main className="flex-1 mahjong-felt rounded-2xl border-2 border-amber-600/35 relative flex flex-col justify-between p-2.5 sm:p-4 overflow-hidden">
        {/* 對家（上方） */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {renderSeatBadge(topPlayer, state.currentTurnSeat === topSeat)}
            {renderMeldsAndFlowers(topPlayer, true)}
          </div>
          <div className="flex gap-0.5 justify-center">
            {Array.from({ length: topPlayer.handCount }).map((_, i) => (
              <MahjongTile key={i} faceDown size="xs" />
            ))}
          </div>
        </div>

        {/* 中間區域：上家（左） + 牌池羅盤 + 下家（右） */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-[160px_1fr_160px] gap-2 items-center my-2">
          {/* 上家（左） */}
          <div className="flex md:flex-col items-center md:items-start justify-between gap-1.5 bg-emerald-950/25 md:bg-transparent p-1.5 md:p-0 rounded-xl">
            {renderSeatBadge(leftPlayer, state.currentTurnSeat === leftSeat)}
            <div className="hidden md:flex flex-wrap gap-0.5 max-w-[140px]">
              {Array.from({ length: Math.min(leftPlayer.handCount, 14) }).map((_, i) => (
                <MahjongTile key={i} faceDown size="xs" />
              ))}
            </div>
            {renderMeldsAndFlowers(leftPlayer, true)}
          </div>

          {/* 牌池中心區 */}
          <div className="flex flex-col items-center justify-center gap-2.5">
            {/* 對家棄牌 */}
            <div className="min-h-[34px] flex justify-center">{renderDiscardRiver(topPlayer)}</div>

            {/* 中央風圈及左右棄牌 */}
            <div className="flex flex-wrap items-center justify-center gap-3 w-full">
              <div className="hidden sm:flex flex-col items-end min-w-[110px]">
                <span className="text-[10px] text-emerald-300/60 mb-0.5">{leftPlayer.name}</span>
                {renderDiscardRiver(leftPlayer)}
              </div>

              {/* 中央風圈資訊 */}
              <div className="bg-emerald-950/85 border-2 border-amber-500/45 rounded-2xl px-5 py-3 text-center shadow-xl min-w-[155px]">
                <div className="text-[11px] tracking-widest text-emerald-300/80">
                  第 {state.roundNumber} 局
                </div>
                <div className="font-serif-tc font-black text-2xl text-amber-300 leading-tight my-0.5">
                  {WIND_LABELS[state.prevalentWind].zh}風圈
                </div>
                <div className="text-xs text-emerald-200/90">
                  剩餘牌數：<span className="font-mono font-bold text-amber-200">{state.wallRemaining}</span>
                </div>

                {secondsLeft !== null && (
                  <div
                    className={`mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-black border ${
                      secondsLeft <= 3
                        ? 'bg-rose-600/35 border-rose-400 text-rose-200 animate-pulse'
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {secondsLeft} 秒
                  </div>
                )}

                {state.lastActionBanner && (
                  <div className="mt-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-[11px] text-amber-200 font-semibold truncate max-w-[170px] mx-auto">
                    {state.lastActionBanner.playerName}：{state.lastActionBanner.zh}
                  </div>
                )}

                {state.lastDiscard && state.phase === 'waiting_claims' && (
                  <div className="mt-2 flex flex-col items-center">
                    <span className="text-[10px] text-amber-300/90 mb-1">
                      最新出牌（{state.players[state.lastDiscard.fromSeat]?.name}）
                    </span>
                    <MahjongTile
                      code={state.lastDiscard.tile.code}
                      size="sm"
                      highlighted
                      showLabel={showLabels}
                    />
                  </div>
                )}
              </div>

              <div className="hidden sm:flex flex-col items-start min-w-[110px]">
                <span className="text-[10px] text-emerald-300/60 mb-0.5">{rightPlayer.name}</span>
                {renderDiscardRiver(rightPlayer)}
              </div>
            </div>

            {/* 自家棄牌 */}
            <div className="min-h-[34px] flex justify-center">{renderDiscardRiver(me)}</div>
          </div>

          {/* 下家（右） */}
          <div className="flex md:flex-col items-center md:items-end justify-between gap-1.5 bg-emerald-950/25 md:bg-transparent p-1.5 md:p-0 rounded-xl">
            {renderSeatBadge(rightPlayer, state.currentTurnSeat === rightSeat)}
            <div className="hidden md:flex flex-wrap justify-end gap-0.5 max-w-[140px]">
              {Array.from({ length: Math.min(rightPlayer.handCount, 14) }).map((_, i) => (
                <MahjongTile key={i} faceDown size="xs" />
              ))}
            </div>
            {renderMeldsAndFlowers(rightPlayer, true)}
          </div>
        </div>

        {/* 操作提示欄 */}
        <div className="min-h-[48px] flex flex-wrap items-center justify-center gap-2 my-1.5">
          {/* 自家回合操作 */}
          {isMyTurn && state.mySelfActions && (
            <>
              {state.mySelfActions.canSelfWin && (
                <button
                  onClick={() => onSelfAction('self_win')}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black text-sm shadow-lg shadow-red-600/40 animate-bounce cursor-pointer"
                >
                  自摸食糊（{state.mySelfActions.selfWinPreview?.cappedFan} 番）
                </button>
              )}
              {state.mySelfActions.concealedKongs.map((code) => (
                <button
                  key={`ck-${code}`}
                  onClick={() => onSelfAction('kong_concealed', code)}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm shadow-md cursor-pointer"
                >
                  暗槓（{TILE_META[code].zh}）
                </button>
              ))}
              {state.mySelfActions.addedKongs.map((code) => (
                <button
                  key={`ak-${code}`}
                  onClick={() => onSelfAction('kong_added', code)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-md cursor-pointer"
                >
                  加槓（{TILE_META[code].zh}）
                </button>
              ))}
              {selectedTileId && (
                <button
                  onClick={() => {
                    onDiscard(selectedTileId);
                    setSelectedTileId(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-emerald-950 font-black text-sm shadow-lg cursor-pointer"
                >
                  打出所選牌
                </button>
              )}
              {!selectedTileId && !state.mySelfActions.canSelfWin && (
                <span className="px-3.5 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold">
                  輪到你打牌{secondsLeft !== null ? `（剩餘 ${secondsLeft} 秒）` : ''} — 點擊選牌，再點一次即可打出
                </span>
              )}
            </>
          )}

          {/* 叫牌操作（食糊 / 槓 / 碰 / 上 / 過） */}
          {canClaim && (
            <div className="flex flex-wrap items-center justify-center gap-2 bg-emerald-950/90 border border-amber-400/50 px-3.5 py-2 rounded-2xl shadow-2xl animate-pop-in">
              {winOption && (
                <button
                  onClick={() => onClaim('win')}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black text-sm shadow-lg cursor-pointer"
                >
                  食糊（{winOption.winPreview?.cappedFan} 番）
                </button>
              )}
              {state.myClaimOptions.some((o) => o.type === 'kong') && (
                <button
                  onClick={() => onClaim('kong')}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm cursor-pointer"
                >
                  明槓
                </button>
              )}
              {state.myClaimOptions.some((o) => o.type === 'pong') && (
                <button
                  onClick={() => onClaim('pong')}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-emerald-950 font-black text-sm cursor-pointer"
                >
                  碰
                </button>
              )}
              {chowOption && chowOption.chowCombos && (
                chowOption.chowCombos.length === 1 ? (
                  <button
                    onClick={() => onClaim('chow', chowOption.chowCombos![0])}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer"
                  >
                    上
                  </button>
                ) : (
                  <button
                    onClick={() => setChowPickerOpen((v) => !v)}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer"
                  >
                    上（{chowOption.chowCombos.length} 種組合）
                  </button>
                )
              )}
              <button
                onClick={() => onClaim('pass')}
                className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-emerald-100 font-bold text-sm cursor-pointer"
              >
                過
              </button>
            </div>
          )}

          {state.phase === 'waiting_claims' && state.hasSubmittedClaim && (
            <span className="px-3.5 py-1.5 rounded-full bg-emerald-950/75 border border-emerald-700/60 text-emerald-200 text-xs">
              等待其他玩家決定…
            </span>
          )}
        </div>

        {/* 多組上牌選擇器 */}
        {chowPickerOpen && chowOption?.chowCombos && (
          <div className="flex flex-wrap justify-center gap-2 mb-2 animate-pop-in">
            {chowOption.chowCombos.map((combo, idx) => (
              <button
                key={idx}
                onClick={() => {
                  onClaim('chow', combo);
                  setChowPickerOpen(false);
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-950/90 hover:bg-emerald-900 border border-sky-400/60 cursor-pointer"
              >
                <span className="text-[11px] text-sky-300 font-bold mr-1">用呢兩張：</span>
                <MahjongTile code={combo[0]} size="sm" showLabel={showLabels} />
                <MahjongTile code={combo[1]} size="sm" showLabel={showLabels} />
              </button>
            ))}
          </div>
        )}

        {/* 自家手牌與副露（下方） */}
        <div className="flex flex-col items-center gap-2 pt-1">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {renderSeatBadge(me, isMyTurn)}
            {renderMeldsAndFlowers(me)}
          </div>

          <div className="flex flex-wrap items-end justify-center gap-1 sm:gap-1.5 pb-1">
            {(me.hand ?? []).map((tile, idx) => {
              const isLastDrawnSlot = isMyTurn && me.hand && idx === me.hand.length - 1 && me.hand.length % 3 === 2;
              return (
                <div key={tile.id} className={isLastDrawnSlot ? 'ml-2 sm:ml-3' : ''}>
                  <MahjongTile
                    code={tile.code}
                    size="lg"
                    clickable={isMyTurn}
                    selected={selectedTileId === tile.id}
                    showLabel={showLabels}
                    onClick={() => handleTileClick(tile.id)}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* 牌局傾計室 */}
        {chatOpen && (
          <div className="absolute right-3 bottom-24 z-40 w-72 sm:w-80 bg-[#082e22]/95 backdrop-blur-md border border-amber-500/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-pop-in">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-emerald-800">
              <span className="font-bold text-xs text-amber-300">牌局傾計</span>
              <button
                onClick={() => setChatOpen(false)}
                className="text-emerald-300 hover:text-white cursor-pointer"
                title="關閉"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="h-44 overflow-y-auto p-3 space-y-2 text-xs">
              {chatMessages.length === 0 ? (
                <div className="text-emerald-400/60 text-center py-8">
                  同雀友打個招呼，或者點選下方快捷語句！
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="leading-snug">
                    <span className="font-bold text-amber-300 mr-1.5">{m.senderName}：</span>
                    <span className="text-emerald-50">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            {/* 廣東話快捷語句 */}
            <div className="px-2.5 py-1.5 border-t border-emerald-800/70 flex flex-wrap gap-1">
              {QUICK_EMOTES.map((phrase) => (
                <button
                  key={phrase}
                  onClick={() => onSendChat(phrase)}
                  className="px-2 py-0.5 rounded-full bg-emerald-900/80 hover:bg-emerald-800 text-[11px] text-amber-200 border border-emerald-700/60 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendChat} className="flex gap-1.5 p-2 border-t border-emerald-800">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="輸入訊息…"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-950 border border-emerald-700 text-xs text-amber-50 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
              <button
                type="submit"
                className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-emerald-950 cursor-pointer"
                title="傳送"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </main>

      {/* 彈出視窗 */}
      <FanGuideModal
        open={fanGuideOpen}
        onClose={() => setFanGuideOpen(false)}
        minFan={state.settings.minFan}
        maxFan={state.settings.maxFan}
      />

      {state.phase === 'round_over' && (
        <RoundOverModal state={state} showLabels={showLabels} onNextRound={onNextRound} />
      )}
    </div>
  );
};
