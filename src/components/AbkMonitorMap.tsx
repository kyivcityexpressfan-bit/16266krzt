import React, { useState } from 'react';
import { AlertLevel, OblastStatus, TargetVector } from '../types/bot';

interface AbkMonitorMapProps {
  oblasts: OblastStatus[];
  currentLevel: AlertLevel;
  activeVectors: TargetVector[];
  yellowDistanceKm: number;
  redDistanceKm: number;
  onToggleOblast: (oblastId: string) => void;
}

interface OblastShape {
  id: string;
  points: string;
  cx: number;
  cy: number;
  shortUk: string;
}

// Cartographically proportioned Ukraine oblast SVG layout (viewBox 0 0 800 540)
const OBLAST_SHAPES: OblastShape[] = [
  { id: 'volyn', points: '115,58 175,45 192,102 145,132 102,112', cx: 145, cy: 90, shortUk: 'Волинь' },
  { id: 'rivne', points: '175,45 245,44 260,115 210,148 192,102', cx: 218, cy: 90, shortUk: 'Рівне' },
  { id: 'zhytomyr', points: '245,44 338,48 345,152 275,165 260,115', cx: 298, cy: 102, shortUk: 'Житомир' },
  { id: 'kyiv', points: '338,48 410,55 430,152 382,188 345,152', cx: 382, cy: 118, shortUk: 'Київщина' },
  { id: 'chernihiv', points: '410,55 505,36 530,118 468,148 430,152', cx: 468, cy: 96, shortUk: 'Чернігів' },
  { id: 'sumy', points: '505,36 575,58 602,145 538,162 530,118', cx: 552, cy: 104, shortUk: 'Суми' },

  { id: 'lviv', points: '72,135 145,132 162,190 112,232 62,192', cx: 112, cy: 175, shortUk: 'Львів' },
  { id: 'ternopil', points: '145,132 210,148 212,216 168,225 162,190', cx: 182, cy: 182, shortUk: 'Тернопіль' },
  { id: 'khmelnytskyi', points: '210,148 275,165 268,242 212,216', cx: 242, cy: 194, shortUk: 'Хмельн.' },
  { id: 'vinnytsia', points: '275,165 345,152 365,248 292,268 268,242', cx: 315, cy: 214, shortUk: 'Вінниця' },
  { id: 'cherkasy', points: '345,152 382,188 455,182 478,236 392,256 365,248', cx: 416, cy: 214, shortUk: 'Черкаси' },
  { id: 'poltava', points: '455,182 538,162 585,205 552,254 478,236', cx: 522, cy: 212, shortUk: 'Полтава' },
  { id: 'kharkiv', points: '538,162 602,145 668,175 656,248 585,252 585,205', cx: 615, cy: 204, shortUk: 'Харків' },
  { id: 'luhansk', points: '668,175 745,198 756,292 694,296 656,248', cx: 706, cy: 245, shortUk: 'Луганськ' },

  { id: 'zakarpattia', points: '34,218 82,212 112,232 95,274 36,264', cx: 72, cy: 242, shortUk: 'Закарп.' },
  { id: 'ivano-frankivsk', points: '82,212 162,190 168,225 142,272 95,274 112,232', cx: 132, cy: 238, shortUk: 'Ів.-Фр.' },
  { id: 'chernivtsi', points: '142,272 212,254 225,286 155,296', cx: 185, cy: 278, shortUk: 'Чернівці' },

  { id: 'kirovohrad', points: '365,248 478,236 512,286 420,308 355,286', cx: 432, cy: 274, shortUk: 'Кропивн.' },
  { id: 'dnipropetrovsk', points: '478,236 585,252 604,316 518,332 512,286', cx: 545, cy: 288, shortUk: 'Дніпро' },
  { id: 'donetsk', points: '656,248 694,296 682,368 625,356 604,316 585,252', cx: 642, cy: 312, shortUk: 'Донецьк' },

  { id: 'odesa', points: '258,310 342,302 358,386 286,448 242,418 272,368', cx: 302, cy: 372, shortUk: 'Одеса' },
  { id: 'mykolaiv', points: '342,302 420,308 438,378 368,392 358,386', cx: 392, cy: 348, shortUk: 'Миколаїв' },
  { id: 'kherson', points: '420,308 512,332 522,406 438,398 438,378', cx: 474, cy: 364, shortUk: 'Херсон' },
  { id: 'zaporizhzhia', points: '518,332 604,316 625,356 592,408 522,406', cx: 565, cy: 364, shortUk: 'Запоріжжя' },
  { id: 'crimea', points: '454,422 536,422 562,462 508,504 445,482', cx: 500, cy: 462, shortUk: 'АР Крим' },
];

const IRPIN_POS = { x: 368, y: 112 };
const KYIV_CITY_POS = { x: 382, y: 118 };

export const AbkMonitorMap: React.FC<AbkMonitorMapProps> = ({
  oblasts,
  currentLevel,
  activeVectors,
  yellowDistanceKm,
  redDistanceKm,
  onToggleOblast,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const oblastMap = new Map(oblasts.map((o) => [o.id, o]));
  const alertCount = oblasts.filter((o) => o.alert).length;
  const hovered = hoveredId ? oblastMap.get(hoveredId) : null;
  const kyivActive = oblastMap.get('kyiv')?.alert ?? false;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Карта ABK Monitor · Оперативна обстановка
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Сектор Ірпінь · Активних тривог по регіонах:{' '}
            <span className="font-mono tabular-nums text-slate-200">{alertCount}</span> /{' '}
            <span className="font-mono tabular-nums">{oblasts.length}</span>
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-600/80 border border-rose-400" />
            <span>Тривога</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/80 border border-amber-300" />
            <span>Ціль до міста</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-slate-700" />
            <span>Без загрози</span>
          </span>
        </div>
      </div>

      <div className="relative p-4 bg-[#0b101b]">
        <svg
          viewBox="0 0 800 530"
          className="w-full h-auto max-h-[430px] select-none"
          role="img"
          aria-label="Карта повітряних тривог України ABK Monitor з виділенням Ірпеня"
        >
          <defs>
            <pattern id="abkGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="1" />
            </pattern>
            <marker id="vectorArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#f59e0b" />
            </marker>
          </defs>

          <rect width="800" height="530" fill="url(#abkGrid)" />

          {/* Oblasts */}
          {OBLAST_SHAPES.map((shape) => {
            const st = oblastMap.get(shape.id);
            const isAlert = Boolean(st?.alert);
            const isKyiv = shape.id === 'kyiv';
            const isHovered = hoveredId === shape.id;

            let fill = '#162032';
            let stroke = '#2b384e';
            if (isAlert) {
              fill = isKyiv && currentLevel === 'red' ? '#b91c1c' : '#991b1b';
              stroke = '#f87171';
            } else if (isKyiv && currentLevel === 'target_movement') {
              fill = '#78350f';
              stroke = '#fbbf24';
            }

            if (isHovered) {
              stroke = '#f8fafc';
            }

            return (
              <g
                key={shape.id}
                onClick={() => onToggleOblast(shape.id)}
                onMouseEnter={() => setHoveredId(shape.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer transition-opacity duration-150"
              >
                <polygon
                  points={shape.points}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isKyiv ? 2 : 1.1}
                  strokeLinejoin="round"
                />
                <text
                  x={shape.cx}
                  y={shape.cy + 3}
                  textAnchor="middle"
                  className="pointer-events-none fill-slate-200 text-[9.5px] font-medium"
                  style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
                >
                  {shape.shortUk}
                </text>
              </g>
            );
          })}

          {/* Proximity zones around Irpin (Yellow & Red distance thresholds from CONFIG) */}
          <circle
            cx={IRPIN_POS.x}
            cy={IRPIN_POS.y}
            r={Math.min(55, Math.max(24, yellowDistanceKm * 0.72))}
            fill="none"
            stroke="rgba(251, 191, 36, 0.35)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <circle
            cx={IRPIN_POS.x}
            cy={IRPIN_POS.y}
            r={Math.min(30, Math.max(12, redDistanceKm * 0.72))}
            fill={currentLevel === 'red' ? 'rgba(239, 68, 68, 0.25)' : 'rgba(239, 68, 68, 0.10)'}
            stroke="rgba(248, 113, 113, 0.6)"
            strokeWidth="1.2"
          />

          {/* Active target trajectories (no PVO or impact coordinates) */}
          {activeVectors.map((vec) => {
            const origin = OBLAST_SHAPES.find((s) => s.id === vec.originOblast);
            const ox = origin ? origin.cx : 468;
            const oy = origin ? origin.cy : 96;
            return (
              <g key={vec.id} className="pointer-events-none">
                <line
                  x1={ox}
                  y1={oy}
                  x2={IRPIN_POS.x}
                  y2={IRPIN_POS.y}
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                  strokeDasharray="5 4"
                  markerEnd="url(#vectorArrow)"
                />
                <circle cx={ox} cy={oy} r="3.5" fill="#f59e0b" />
              </g>
            );
          })}

          {/* Kyiv City marker */}
          <circle
            cx={KYIV_CITY_POS.x}
            cy={KYIV_CITY_POS.y}
            r="3"
            fill={kyivActive ? '#fecaca' : '#94a3b8'}
            className="pointer-events-none"
          />

          {/* Irpin Tactical Focal Pin */}
          <g className="pointer-events-none">
            <circle
              cx={IRPIN_POS.x}
              cy={IRPIN_POS.y}
              r="5"
              fill={
                currentLevel === 'red'
                  ? '#ef4444'
                  : currentLevel === 'yellow' || currentLevel === 'target_movement'
                  ? '#f59e0b'
                  : '#22c55e'
              }
              stroke="#090d16"
              strokeWidth="1.5"
            />
            <rect
              x={IRPIN_POS.x - 42}
              y={IRPIN_POS.y - 24}
              width="58"
              height="16"
              rx="3"
              fill="#090d16"
              stroke={currentLevel === 'red' ? '#ef4444' : '#334155'}
              strokeWidth="1"
            />
            <text
              x={IRPIN_POS.x - 13}
              y={IRPIN_POS.y - 13}
              textAnchor="middle"
              className="fill-slate-100 text-[9.5px] font-semibold"
            >
              м. Ірпінь
            </text>
          </g>
        </svg>

        {/* Bottom Map Info Strip */}
        <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div>
            {hovered ? (
              <span>
                Регіон: <strong className="text-slate-200">{hovered.nameUk}</strong> · Статус:{' '}
                <strong className={hovered.alert ? 'text-rose-400' : 'text-emerald-400'}>
                  {hovered.alert ? 'Повітряна тривога' : 'Відбій'}
                </strong>{' '}
                (натисніть для тесту ABK)
              </span>
            ) : (
              <span>Натисніть на будь-яку область, щоб змоделювати подію ABK Monitor</span>
            )}
          </div>
          <div className="font-mono tabular-nums text-slate-400">
            50.5218°N, 30.2506°E · Радіуси: {redDistanceKm} км / {yellowDistanceKm} км
          </div>
        </div>
      </div>
    </div>
  );
};
