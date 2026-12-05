import React from 'react';
import { TILE_META } from '@shared/tiles';
import { TileCode } from '@shared/types';

interface MahjongTileProps {
  code?: TileCode;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  clickable?: boolean;
  showLabel?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MahjongTileProps['size']>, string> = {
  xs: 'w-6 h-8 rounded-[3px]',
  sm: 'w-8 h-11 rounded-[4px]',
  md: 'w-11 h-[62px] sm:w-12 sm:h-[68px] rounded-[6px]',
  lg: 'w-12 h-[68px] sm:w-14 sm:h-[78px] rounded-[7px]',
};

const ZH_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function PinCircles({ rank }: { rank: number }) {
  // Coordinates on a 40x52 viewBox
  const layouts: Record<number, [number, number, string, number][]> = {
    1: [[20, 26, '#c81e1e', 11]],
    2: [
      [20, 15, '#15803d', 6.2],
      [20, 37, '#1d4ed8', 6.2],
    ],
    3: [
      [11, 12, '#1d4ed8', 5.2],
      [20, 26, '#c81e1e', 5.2],
      [29, 40, '#15803d', 5.2],
    ],
    4: [
      [12, 15, '#1d4ed8', 5.4],
      [28, 15, '#15803d', 5.4],
      [12, 37, '#15803d', 5.4],
      [28, 37, '#1d4ed8', 5.4],
    ],
    5: [
      [11, 13, '#1d4ed8', 4.8],
      [29, 13, '#15803d', 4.8],
      [20, 26, '#c81e1e', 4.8],
      [11, 39, '#15803d', 4.8],
      [29, 39, '#1d4ed8', 4.8],
    ],
    6: [
      [13, 11, '#15803d', 4.6],
      [27, 11, '#15803d', 4.6],
      [13, 28, '#c81e1e', 4.6],
      [27, 28, '#c81e1e', 4.6],
      [13, 41, '#c81e1e', 4.6],
      [27, 41, '#c81e1e', 4.6],
    ],
    7: [
      [10, 10, '#15803d', 4.1],
      [20, 14, '#15803d', 4.1],
      [30, 18, '#15803d', 4.1],
      [13, 30, '#c81e1e', 4.3],
      [27, 30, '#c81e1e', 4.3],
      [13, 42, '#c81e1e', 4.3],
      [27, 42, '#c81e1e', 4.3],
    ],
    8: [
      [13, 9, '#1d4ed8', 4.1],
      [27, 9, '#1d4ed8', 4.1],
      [13, 20, '#1d4ed8', 4.1],
      [27, 20, '#1d4ed8', 4.1],
      [13, 32, '#1d4ed8', 4.1],
      [27, 32, '#1d4ed8', 4.1],
      [13, 43, '#1d4ed8', 4.1],
      [27, 43, '#1d4ed8', 4.1],
    ],
    9: [
      [10, 11, '#15803d', 4.2],
      [20, 11, '#15803d', 4.2],
      [30, 11, '#15803d', 4.2],
      [10, 26, '#c81e1e', 4.2],
      [20, 26, '#c81e1e', 4.2],
      [30, 26, '#c81e1e', 4.2],
      [10, 41, '#1d4ed8', 4.2],
      [20, 41, '#1d4ed8', 4.2],
      [30, 41, '#1d4ed8', 4.2],
    ],
  };

  const dots = layouts[rank] ?? [];
  return (
    <svg viewBox="0 0 40 52" className="w-full h-full">
      {dots.map(([cx, cy, color, r], idx) => (
        <g key={idx}>
          <circle cx={cx} cy={cy} r={r} fill={color} />
          <circle cx={cx} cy={cy} r={r * 0.62} fill="none" stroke="#fffdf7" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={r * 0.25} fill="#fffdf7" />
        </g>
      ))}
    </svg>
  );
}

function SouBamboos({ rank }: { rank: number }) {
  if (rank === 1) {
    // Classic 1-Bamboo stylized jade bird / peacock emblem
    return (
      <svg viewBox="0 0 40 52" className="w-full h-full">
        <circle cx="20" cy="17" r="6" fill="#15803d" />
        <path d="M14 23 Q20 19 26 23 L29 38 Q20 44 11 38 Z" fill="#15803d" />
        <path d="M16 26 L20 35 L24 26" fill="#c81e1e" />
        <circle cx="18" cy="15.5" r="1.2" fill="#fffdf7" />
        <path d="M25 16 L30 14 L26 19 Z" fill="#c81e1e" />
        <line x1="17" y1="40" x2="15" y2="46" stroke="#c81e1e" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="23" y1="40" x2="25" y2="46" stroke="#c81e1e" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  const stick = (x: number, y: number, h: number, color: string, key: number) => (
    <g key={key}>
      <rect x={x - 2.3} y={y} width={4.6} height={h} rx={2.2} fill={color} />
      <line x1={x} y1={y + 2} x2={x} y2={y + h - 2} stroke="#fffdf7" strokeWidth="0.9" opacity="0.7" />
      <line x1={x - 2.2} y1={y + h / 2} x2={x + 2.2} y2={y + h / 2} stroke="#fffdf7" strokeWidth="1" />
    </g>
  );

  const sticks: [number, number, number, string][] = (() => {
    switch (rank) {
      case 2:
        return [
          [20, 7, 16, '#1d4ed8'],
          [20, 29, 16, '#15803d'],
        ];
      case 3:
        return [
          [20, 7, 16, '#1d4ed8'],
          [12, 29, 16, '#15803d'],
          [28, 29, 16, '#15803d'],
        ];
      case 4:
        return [
          [13, 8, 15, '#1d4ed8'],
          [27, 8, 15, '#15803d'],
          [13, 29, 15, '#15803d'],
          [27, 29, 15, '#1d4ed8'],
        ];
      case 5:
        return [
          [11, 8, 15, '#15803d'],
          [29, 8, 15, '#1d4ed8'],
          [20, 19, 14, '#c81e1e'],
          [11, 29, 15, '#1d4ed8'],
          [29, 29, 15, '#15803d'],
        ];
      case 6:
        return [
          [10, 8, 15, '#15803d'],
          [20, 8, 15, '#15803d'],
          [30, 8, 15, '#15803d'],
          [10, 29, 15, '#1d4ed8'],
          [20, 29, 15, '#1d4ed8'],
          [30, 29, 15, '#1d4ed8'],
        ];
      case 7:
        return [
          [20, 5, 12, '#c81e1e'],
          [10, 20, 12, '#15803d'],
          [20, 20, 12, '#1d4ed8'],
          [30, 20, 12, '#15803d'],
          [10, 35, 12, '#15803d'],
          [20, 35, 12, '#1d4ed8'],
          [30, 35, 12, '#15803d'],
        ];
      case 8:
        return [
          [10, 6, 13, '#15803d'],
          [20, 6, 13, '#15803d'],
          [30, 6, 13, '#15803d'],
          [15, 20, 12, '#1d4ed8'],
          [25, 20, 12, '#1d4ed8'],
          [10, 34, 13, '#15803d'],
          [20, 34, 13, '#15803d'],
          [30, 34, 13, '#15803d'],
        ];
      case 9:
      default:
        return [
          [10, 5, 12, '#c81e1e'],
          [20, 5, 12, '#1d4ed8'],
          [30, 5, 12, '#15803d'],
          [10, 20, 12, '#c81e1e'],
          [20, 20, 12, '#1d4ed8'],
          [30, 20, 12, '#15803d'],
          [10, 35, 12, '#c81e1e'],
          [20, 35, 12, '#1d4ed8'],
          [30, 35, 12, '#15803d'],
        ];
    }
  })();

  return (
    <svg viewBox="0 0 40 52" className="w-full h-full">
      {sticks.map(([x, y, h, color], i) => stick(x, y, h, color, i))}
    </svg>
  );
}

export const MahjongTile: React.FC<MahjongTileProps> = ({
  code,
  faceDown = false,
  size = 'md',
  selected = false,
  highlighted = false,
  clickable = false,
  showLabel = false,
  onClick,
  className = '',
}) => {
  const sizeCls = SIZE_CLASSES[size];

  if (faceDown || !code) {
    return (
      <div
        className={`tile-back relative select-none border border-emerald-950/60 ${sizeCls} ${className}`}
      >
        <div className="absolute inset-1 rounded-[2px] border border-emerald-300/20" />
      </div>
    );
  }

  const meta = TILE_META[code];

  const renderFace = () => {
    if (meta.suit === 'pin') {
      return <PinCircles rank={meta.rank} />;
    }
    if (meta.suit === 'sou') {
      return <SouBamboos rank={meta.rank} />;
    }
    if (meta.suit === 'man') {
      const topTextSize = size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-xs' : 'text-lg sm:text-xl';
      const botTextSize = size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-xs' : 'text-lg sm:text-xl';
      return (
        <div className="flex flex-col items-center justify-center leading-none font-serif-tc font-black w-full h-full">
          <span className={`${topTextSize} text-slate-900`}>{ZH_NUMS[meta.rank]}</span>
          <span className={`${botTextSize} text-red-700 -mt-0.5`}>萬</span>
        </div>
      );
    }
    if (meta.suit === 'wind') {
      const txtSize = size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-base' : 'text-2xl sm:text-3xl';
      return (
        <div className={`flex items-center justify-center w-full h-full font-serif-tc font-black text-slate-900 ${txtSize}`}>
          {meta.zh}
        </div>
      );
    }
    if (meta.suit === 'dragon') {
      const txtSize = size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-base' : 'text-2xl sm:text-3xl';
      if (code === 'B') {
        // White Dragon (白板): classic royal blue frame
        return (
          <div className="w-full h-full p-1.5 flex items-center justify-center">
            <div className="w-full h-full rounded-[3px] border-2 border-blue-700/90 flex items-center justify-center">
              <div className="w-[75%] h-[78%] border border-blue-500/50 rounded-[1px]" />
            </div>
          </div>
        );
      }
      const color = code === 'C' ? 'text-red-700' : 'text-emerald-700';
      return (
        <div className={`flex items-center justify-center w-full h-full font-serif-tc font-black ${color} ${txtSize}`}>
          {meta.zh}
        </div>
      );
    }
    // Flowers & Seasons
    const isSeason = meta.rank <= 4;
    const txtSize = size === 'xs' ? 'text-[10px]' : size === 'sm' ? 'text-sm' : 'text-xl sm:text-2xl';
    const numSize = size === 'xs' ? 'text-[7px]' : 'text-[9px]';
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center font-serif-tc font-black">
        <span className={`absolute top-0.5 left-1 font-sans font-bold ${numSize} ${isSeason ? 'text-red-600' : 'text-blue-700'}`}>
          {meta.flowerSeatNumber}
        </span>
        <span className={`${txtSize} ${isSeason ? 'text-red-600' : 'text-emerald-700'}`}>
          {meta.zh}
        </span>
      </div>
    );
  };

  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={clickable ? onClick : undefined}
      title={meta.zh}
      className={`tile-ivory relative select-none border border-amber-900/20 flex items-center justify-center transition-all duration-150 ${sizeCls} ${
        clickable ? 'cursor-pointer hover:-translate-y-1.5 active:translate-y-0' : 'cursor-default'
      } ${selected ? '-translate-y-3 ring-2 ring-amber-400 shadow-amber-400/40' : ''} ${
        highlighted ? 'ring-2 ring-amber-300 shadow-lg shadow-amber-400/50' : ''
      } ${className}`}
    >
      {renderFace()}
      {showLabel && size !== 'xs' && (
        <span className="absolute bottom-0.5 right-0.5 px-0.5 rounded bg-slate-900/75 text-[8px] font-sans font-bold text-amber-100 leading-tight">
          {meta.zh}
        </span>
      )}
    </button>
  );
};
