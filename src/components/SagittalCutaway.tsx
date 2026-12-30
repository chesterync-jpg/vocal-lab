import { HelpCircle } from 'lucide-react';
import type { HelpTopicId } from '../data/glossary';
import { clamp, safeNum, type FrameMetrics } from '../types/vocal';

interface SagittalCutawayProps {
  frame: FrameMetrics | null;
  onExplain: (topic: HelpTopicId) => void;
}

export function SagittalCutaway({ frame, onExplain }: SagittalCutawayProps) {
  const active = Boolean(frame?.isVoiced);
  const ipaX = active && frame?.ipaX != null ? clamp(safeNum(frame?.ipaX, 0.52), 0.08, 0.92) : 0.52;
  const ipaY = active && frame?.ipaY != null ? clamp(safeNum(frame?.ipaY, 0.5), 0.08, 0.92) : 0.5;
  const rColor = active ? clamp(safeNum(frame?.rColorStrength, 0), 0, 1) : 0;
  const ringRatio = active ? clamp(safeNum(frame?.ringScore, 0) / 100, 0, 1) : 0;
  const dfDelta = active ? clamp(safeNum(frame?.dfDelta, 0), -120, 120) : 0;

  // Map normalized vowel coords onto tongue hump peak inside oral cavity (front=left)
  const humpX = 68 + ipaX * 68; // 73 (front) .. 130 (back)
  const humpY = 88 + ipaY * 44; // 91 (high) .. 128 (low)

  // Slight bunched tip curl hint for American English /ɜ˞/, /ɚ/
  const tipLift = rColor * 14;
  const tipX = 52 + rColor * 8;
  const tipY = 122 - tipLift;

  const tonguePath = [
    `M 58 148`,
    `Q ${tipX} ${tipY} ${(tipX + humpX) * 0.5} ${Math.min(tipY, humpY) + 4}`,
    `Q ${humpX} ${humpY - 8} ${humpX + 26} ${humpY + 14}`,
    `Q 148 158 134 196`,
    `L 96 196`,
    `Q 80 164 58 148`,
    `Z`,
  ].join(' ');

  // Larynx vertical marker: negative ΔDf = lowered (moves down), positive = raised (moves up)
  const larynxY = 198 - (dfDelta / 120) * 28; // 170 (high) .. 226 (low)
  const larynxColor =
    !active
      ? '#76716a'
      : dfDelta <= -18
        ? '#5ec29a'
        : dfDelta >= 38
          ? '#e8715f'
          : '#f2b45b';

  // Jaw drop subtle hint (mirrors open low vowels)
  const jawDrop = active ? Math.max(0, (ipaY - 0.35) * 14) : 2;

  return (
    <div className="studio-panel relative flex h-full w-full flex-col overflow-hidden rounded-2xl p-1.5">
      <div className="flex items-center justify-between gap-1 px-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => onExplain('vocal-tract')}
          className="flex min-w-0 items-center gap-1 rounded-md text-left text-[10px] font-semibold uppercase tracking-wider text-[#a8a29a] transition-colors hover:text-[#f3efea]"
        >
          <span className="truncate">Mouth &amp; Throat</span>
          <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-60" />
        </button>
        <button
          type="button"
          onClick={() => onExplain('throat-depth')}
          className="font-mono-num shrink-0 text-[10px]"
          style={{ color: larynxColor }}
        >
          {active && frame?.dfDelta !== null
            ? `${dfDelta > 0 ? '+' : ''}${Math.round(dfDelta)}`
            : 'Base'}
        </button>
      </div>

      <svg
        viewBox="0 0 210 260"
        className="h-full w-full flex-1 select-none"
        role="img"
        aria-label="2D sagittal mouth and throat cutaway showing tongue arch, palate ring glow, and larynx depth"
      >
        <defs>
          <radialGradient id="sagittal-mask-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f2b45b" stopOpacity={0.18 + ringRatio * 0.68} />
            <stop offset="65%" stopColor="#f2b45b" stopOpacity={ringRatio * 0.22} />
            <stop offset="100%" stopColor="#f2b45b" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer minimalist head/throat profile */}
        <path
          d={`M 74 20
              C 56 32, 48 52, 44 68
              L 24 94
              C 22 98, 25 103, 34 103
              L 42 103
              L 42 114
              C 36 116, 36 122, 43 124
              L 43 ${129 + jawDrop * 0.5}
              C 36 ${131 + jawDrop * 0.6}, 36 ${137 + jawDrop * 0.7}, 45 ${140 + jawDrop * 0.7}
              L 45 ${156 + jawDrop}
              C 46 ${167 + jawDrop}, 64 ${170 + jawDrop}, 88 ${168 + jawDrop * 0.5}
              L 96 244
              M 164 244
              L 164 128
              C 166 78, 144 34, 108 20`}
          fill="rgba(255,255,255,0.02)"
          stroke="rgba(243,239,234,0.22)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Hard palate / alveolar ridge & soft palate arch */}
        <path
          d="M 46 113 Q 56 96, 74 88 Q 108 74, 134 90 Q 146 98, 148 118 L 148 242"
          fill="none"
          stroke="rgba(243,239,234,0.34)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Front-palate / mask oral ring glow (2-4 kHz energy) */}
        <circle
          cx="62"
          cy="97"
          r={16 + ringRatio * 20}
          fill="url(#sagittal-mask-glow)"
        />
        <text
          x="32"
          y="78"
          fill={ringRatio > 0.45 ? '#f2b45b' : '#76716a'}
          fontSize="9"
          fontWeight="600"
        >
          CARRY
        </text>

        {/* Dynamic tongue arch curve */}
        <path
          d={tonguePath}
          fill={
            rColor >= 0.45
              ? 'rgba(242,180,91,0.32)'
              : active
                ? 'rgba(94,194,154,0.28)'
                : 'rgba(168,162,154,0.16)'
          }
          stroke={
            rColor >= 0.45
              ? '#f2b45b'
              : active
                ? '#5ec29a'
                : 'rgba(168,162,154,0.45)'
          }
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Throat column guide + baseline tick */}
        <line
          x1="126"
          y1="166"
          x2="126"
          y2="232"
          stroke="rgba(243,239,234,0.12)"
          strokeWidth="2"
          strokeDasharray="3 3"
        />
        <line
          x1="110"
          y1="198"
          x2="142"
          y2="198"
          stroke="rgba(243,239,234,0.28)"
          strokeWidth="1"
        />
        <text x="151" y="201" fill="#76716a" fontSize="8">
          BASE
        </text>

        {/* Larynx depth marker (audio-driven via ΔDf) */}
        <g transform={`translate(0, ${larynxY.toFixed(1)})`}>
          <rect
            x="104"
            y="-7"
            width="44"
            height="14"
            rx="7"
            fill={larynxColor}
            fillOpacity={active ? 0.25 : 0.14}
            stroke={larynxColor}
            strokeWidth="1.8"
          />
          <circle cx="126" cy="0" r="3" fill={larynxColor} />
        </g>

        <text x="95" y="252" fill="#76716a" fontSize="8.5" fontWeight="600">
          VOICE BOX (DEPTH)
        </text>
      </svg>
    </div>
  );
}
