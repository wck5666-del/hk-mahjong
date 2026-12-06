import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Plus,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import { WIND_LABELS, WINDS } from '@shared/tiles';
import { GameStateSnapshot, RoomSettings } from '@shared/types';
import { MahjongTile } from './MahjongTile';

interface LobbyProps {
  state: GameStateSnapshot | null;
  playerName: string;
  initialRoomCode: string;
  error: string | null;
  onPlayerNameChange: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onAddBot: (seat?: number) => void;
  onRemoveBot: (seat: number) => void;
  onStartGame: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  state,
  playerName,
  initialRoomCode,
  error,
  onPlayerNameChange,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStartGame,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const copyText = (text: string, type: 'code' | 'link') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 1800);
  };

  // --- 首頁（未進入房間） ---
  if (!state) {
    return (
      <div className="min-h-screen mahjong-felt flex flex-col items-center justify-center p-4">
        <div className="max-w-lg w-full">
          {/* 裝飾麻雀牌 */}
          <div className="flex justify-center gap-2 mb-5">
            <MahjongTile code="C" size="md" className="-rotate-6" />
            <MahjongTile code="F" size="md" className="-translate-y-1.5" />
            <MahjongTile code="B" size="md" className="rotate-6" />
          </div>

          <div className="text-center mb-6">
            <h1 className="text-4xl sm:text-5xl font-black font-serif-tc text-amber-200 tracking-wide drop-shadow">
              香港麻雀
            </h1>
            <p className="text-emerald-200/90 text-sm sm:text-base mt-1 font-medium">
              正宗香港舊章 · 好友連線對戰及電腦陪打
            </p>
          </div>

          <div className="bg-[#083024]/90 backdrop-blur-md border border-amber-500/35 rounded-2xl p-6 shadow-2xl space-y-5">
            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold tracking-wider text-amber-300/90 mb-1.5">
                你的名稱
              </label>
              <input
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                placeholder="例如：阿明 / 雀聖"
                className="w-full px-4 py-3 rounded-xl bg-emerald-950/80 border border-emerald-700/70 text-amber-50 placeholder-emerald-500 focus:outline-none focus:ring-2 focus:ring-amber-400/70"
              />
            </div>

            <button
              onClick={onCreateRoom}
              disabled={!playerName.trim()}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 text-emerald-950 font-bold text-base shadow-lg shadow-amber-500/20 transition cursor-pointer"
            >
              開新枱
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-emerald-700/60" />
              <span className="px-3 text-xs text-emerald-300/70 tracking-widest">
                或加入好友房間
              </span>
              <div className="flex-grow border-t border-emerald-700/60" />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="輸入房間號碼"
                className="flex-1 px-4 py-3 rounded-xl bg-emerald-950/80 border border-emerald-700/70 text-amber-100 font-mono font-bold tracking-widest text-center uppercase placeholder-emerald-600 focus:outline-none focus:ring-2 focus:ring-amber-400/70"
              />
              <button
                onClick={() => onJoinRoom(joinCode)}
                disabled={!playerName.trim() || joinCode.trim().length < 4}
                className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-amber-50 font-bold transition cursor-pointer"
              >
                加入房間
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-emerald-300/60 mt-4">
            144 隻牌 · 3番起糊（可自訂）· 支援花牌補花 · 即時連線對戰
          </p>
        </div>
      </div>
    );
  }

  // --- 房間大廳 ---
  const myPlayer = state.players[state.mySeat];
  const isHost = myPlayer?.isHost ?? false;
  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;

  return (
    <div className="min-h-screen mahjong-felt flex flex-col items-center justify-center p-4">
      <div className="max-w-3xl w-full bg-[#083024]/92 backdrop-blur-md border border-amber-500/35 rounded-2xl p-5 sm:p-7 shadow-2xl">
        {/* 頂部欄 */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-700/50">
          <div>
            <h2 className="text-2xl font-black font-serif-tc text-amber-200 flex items-center gap-2">
              <Users className="w-6 h-6 text-amber-400" />
              牌局大廳
            </h2>
            <p className="text-xs text-emerald-300/80 mt-0.5">
              將房間號碼或邀請連結傳給朋友，空位會於開局時自動補上電腦雀友！
            </p>
          </div>
          <button
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-rose-200 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            離開房間
          </button>
        </div>

        {/* 邀請橫幅 */}
        <div className="mt-4 p-3.5 rounded-xl bg-emerald-950/75 border border-amber-400/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs tracking-wider text-emerald-300/80">房間號碼</span>
            <span className="text-2xl font-mono font-black tracking-[0.2em] text-amber-300">
              {state.roomCode}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => copyText(state.roomCode, 'code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 text-amber-100 text-xs font-semibold transition cursor-pointer"
            >
              {copiedType === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedType === 'code' ? '已複製！' : '複製房號'}
            </button>
            <button
              onClick={() => copyText(inviteUrl, 'link')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Link2 className="w-3.5 h-3.5" />}
              {copiedType === 'link' ? '已複製連結！' : '複製邀請連結'}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs">
            {error}
          </div>
        )}

        {/* 四門座位 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
          {WINDS.map((wind, seatIdx) => {
            const p = state.players[seatIdx];
            const wLabel = WIND_LABELS[wind];
            return (
              <div
                key={wind}
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  p
                    ? seatIdx === state.mySeat
                      ? 'bg-amber-500/15 border-amber-400/50'
                      : 'bg-emerald-900/45 border-emerald-700/60'
                    : 'bg-emerald-950/40 border-dashed border-emerald-700/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-emerald-950 border border-amber-400/40 flex flex-col items-center justify-center shrink-0">
                    <span className="font-serif-tc font-black text-amber-300 text-lg leading-none">
                      {wLabel.zh}
                    </span>
                    <span className="text-[9px] text-emerald-300/80">{wLabel.zh}位</span>
                  </div>
                  <div className="min-w-0">
                    {p ? (
                      <>
                        <div className="font-bold text-amber-50 truncate flex items-center gap-1.5">
                          {p.name}
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          {p.isBot && <Bot className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                        </div>
                        <div className="text-xs text-emerald-300/80">
                          {p.isBot ? '電腦雀友' : seatIdx === state.mySeat ? '你自己' : '好友已入座'}
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-emerald-400/60 italic">等待玩家加入…</div>
                    )}
                  </div>
                </div>

                {isHost && (
                  <div>
                    {!p ? (
                      <button
                        onClick={() => onAddBot(seatIdx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 text-xs font-semibold text-amber-100 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        加入電腦
                      </button>
                    ) : p.isBot ? (
                      <button
                        onClick={() => onRemoveBot(seatIdx)}
                        className="p-1.5 rounded-lg hover:bg-rose-900/60 text-rose-300 transition cursor-pointer"
                        title="移除電腦雀友"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 香港麻雀規則設定 */}
        <div className="mt-5 p-4 rounded-xl bg-emerald-950/60 border border-emerald-800/60">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-300/90 mb-3">
            <Settings2 className="w-4 h-4" />
            香港麻雀規則設定 {!isHost && '（由房主設定）'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            {/* 起糊番數 */}
            <div>
              <div className="text-xs text-emerald-300/80 mb-1">起糊番數</div>
              <div className="flex gap-1.5">
                {[3, 0].map((val) => (
                  <button
                    key={val}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ minFan: val })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition ${
                      state.settings.minFan === val
                        ? 'bg-amber-500 text-emerald-950 border-amber-400'
                        : 'bg-emerald-900/50 text-emerald-200 border-emerald-700/60 hover:bg-emerald-800/60'
                    } ${!isHost ? 'opacity-70 cursor-default' : 'cursor-pointer'}`}
                  >
                    {val === 3 ? '3番起糊' : '0番（雞糊）'}
                  </button>
                ))}
              </div>
            </div>

            {/* 滿糊上限 */}
            <div>
              <div className="text-xs text-emerald-300/80 mb-1">滿糊上限</div>
              <div className="flex gap-1.5">
                {[8, 10].map((val) => (
                  <button
                    key={val}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ maxFan: val })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition ${
                      state.settings.maxFan === val
                        ? 'bg-amber-500 text-emerald-950 border-amber-400'
                        : 'bg-emerald-900/50 text-emerald-200 border-emerald-700/60 hover:bg-emerald-800/60'
                    } ${!isHost ? 'opacity-70 cursor-default' : 'cursor-pointer'}`}
                  >
                    {val} 番
                  </button>
                ))}
              </div>
            </div>

            {/* 花牌開關 */}
            <div>
              <div className="text-xs text-emerald-300/80 mb-1">花牌設定</div>
              <div className="flex gap-1.5">
                {[true, false].map((val) => (
                  <button
                    key={String(val)}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ enableFlowers: val })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition ${
                      state.settings.enableFlowers === val
                        ? 'bg-amber-500 text-emerald-950 border-amber-400'
                        : 'bg-emerald-900/50 text-emerald-200 border-emerald-700/60 hover:bg-emerald-800/60'
                    } ${!isHost ? 'opacity-70 cursor-default' : 'cursor-pointer'}`}
                  >
                    {val ? '有花（144張）' : '無花（136張）'}
                  </button>
                ))}
              </div>
            </div>

            {/* 出牌限時 */}
            <div>
              <div className="text-xs text-emerald-300/80 mb-1">出牌限時</div>
              <div className="grid grid-cols-5 gap-1">
                {[0, 3, 10, 15, 30].map((sec) => (
                  <button
                    key={sec}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ turnTimeLimitSec: sec })}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition ${
                      state.settings.turnTimeLimitSec === sec
                        ? 'bg-amber-500 text-emerald-950 border-amber-400'
                        : 'bg-emerald-900/50 text-emerald-200 border-emerald-700/60 hover:bg-emerald-800/60'
                    } ${!isHost ? 'opacity-70 cursor-default' : 'cursor-pointer'}`}
                  >
                    {sec === 0 ? '不限' : `${sec}秒`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 開始遊戲按鈕 */}
        <div className="mt-5">
          {isHost ? (
            <button
              onClick={onStartGame}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-emerald-950 font-black text-base flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              開枱打牌（空位自動補電腦）
            </button>
          ) : (
            <div className="text-center py-3 rounded-xl bg-emerald-950/60 border border-emerald-800/50 text-amber-200/90 text-sm font-medium">
              等待房主開始牌局…
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
