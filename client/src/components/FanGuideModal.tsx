import React from 'react';
import { X } from 'lucide-react';

interface FanGuideModalProps {
  open: boolean;
  onClose: () => void;
  minFan: number;
  maxFan: number;
}

const FAN_LIST = [
  { zh: '十三么', desc: '十三張么九及字牌，另加其中一張作眼', fan: '13 番 (例牌)' },
  { zh: '大四喜', desc: '東、南、西、北四副刻子或槓', fan: '13 番 (例牌)' },
  { zh: '十八羅漢', desc: '四副槓牌另加一對眼', fan: '13 番 (例牌)' },
  { zh: '字一色 / 清么九 / 九蓮寶燈', desc: '全字牌 / 全一、九牌 / 門清同色 1112345678999', fan: '10 番 (例牌)' },
  { zh: '大三元 / 坎坎糊 / 八仙過海', desc: '中發白三刻 / 四暗刻 / 齊集八隻花牌', fan: '8 番' },
  { zh: '清一色', desc: '全副牌只有萬、筒或索其中一種花色', fan: '7 番' },
  { zh: '小四喜', desc: '三副風刻另加第四種風牌作眼', fan: '6 番' },
  { zh: '小三元', desc: '兩副箭刻另加第三種箭牌作眼', fan: '5 番' },
  { zh: '花么九', desc: '全副牌由一、九及字牌組成的對對糊', fan: '4 番' },
  { zh: '混一色', desc: '單一花色配搭字牌（風牌或箭牌）', fan: '3 番' },
  { zh: '對對糊', desc: '四副刻子或槓另加一對眼', fan: '3 番' },
  { zh: '一台花', desc: '齊集春夏秋冬（四季）或梅蘭菊竹（四君子）', fan: '2 番' },
  { zh: '平糊', desc: '四副順子另加一對眼，不含字牌', fan: '1 番' },
  { zh: '門前清 / 自摸 / 槓上開花 / 搶槓 / 海底撈月', desc: '無上碰明槓 / 自己摸糊 / 補槓摸糊 / 搶加槓 / 最後一張', fan: '各 1 番' },
  { zh: '番子 (中發白) / 圈風 / 門風', desc: '三元牌刻子 / 當圈風刻 / 自家門風刻', fan: '各 1 番' },
  { zh: '正花 / 無花', desc: '摸到對應自家方位花牌 (1-4) / 全局無花', fan: '各 1 番' },
];

export const FanGuideModal: React.FC<FanGuideModalProps> = ({ open, onClose, minFan, maxFan }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#0a3829] border border-amber-500/40 rounded-2xl max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-700/50">
          <div>
            <h2 className="text-lg font-bold text-amber-300 font-serif-tc">
              香港麻雀番數表
            </h2>
            <p className="text-xs text-emerald-200/80">
              本房規則：{minFan} 番起糊 · {maxFan} 番滿糊上限
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-emerald-800/60 text-emerald-200 transition cursor-pointer"
            title="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-2">
          {FAN_LIST.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-emerald-950/55 border border-emerald-800/40"
            >
              <div>
                <div className="font-serif-tc font-bold text-amber-100 text-sm">{item.zh}</div>
                <div className="text-xs text-emerald-300/80">{item.desc}</div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold border border-amber-400/30">
                {item.fan}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
