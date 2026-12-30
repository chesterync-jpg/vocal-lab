import { HelpCircle } from 'lucide-react';
import { IPA_VOWELS } from '../audio/vowelMap';
import type { HelpTopicId } from '../data/glossary';
import {
  clamp,
  safeNum,
  type FrameMetrics,
  type IpaVowelId,
  type VoicedPoint,
} from '../types/vocal';

interface IpaQuadrilateralProps {
  currentFrame: FrameMetrics | null;
  liveTrail: VoicedPoint[];
  clusterPoints: VoicedPoint[];
  ghostPoints: VoicedPoint[];
  showGhost: boolean;
  targetVowels: IpaVowelId[];
  onExplain: (topic: HelpTopicId) => void;
}

const VB_W = 360;
const VB_H = 290;
const PAD_X = 28;
const PAD_TOP = 26;
const PAD_BOTTOM = 26;
const INNER_W = VB_W - PAD_X * 2;
const INNER_H = VB_H - PAD_TOP - PAD_BOTTOM;

function toSvgX(nx: number): number {
  return PAD_X + clamp(safeNum(nx, 0.5), 0.02, 0.98) * INNER_W;
}

function toSvgY(ny: number): number {
  return PAD_TOP + clamp(safeNum(ny, 0.5), 0.02, 0.98) * INNER_H;
}

function buildPolyline(points: VoicedPoint[]): string {
  if (points.length < 2) return '';
  return points
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`)
    .join(' ');
}

export function IpaQuadrilateral({
  currentFrame,
  liveTrail,
  clusterPoints,
  ghostPoints,
  showGhost,
  targetVowels,
  onExplain,
}: IpaQuadrilateralProps) {
  const highPitchLocked = Boolean(currentFrame?.isHighPitch);
  const hasLiveDot =
    currentFrame !== null &&
    currentFrame.isVoiced &&
    !highPitchLocked &&
    currentFrame.ipaX !== null &&
    currentFrame.ipaY !== null;

  const liveX = hasLiveDot ? toSvgX(currentFrame.ipaX ?? 0.5) : 0;
  const liveY = hasLiveDot ? toSvgY(currentFrame.ipaY ?? 0.5) : 0;
  const rColor = clamp(safeNum(currentFrame?.rColorStrength, 0), 0, 1);

  // Classic American English IPA trapezoid vertices
  const trapPath = [
    [toSvgX(0.08), toSvgY(0.08)],
    [toSvgX(0.92), toSvgY(0.08)],
    [toSvgX(0.92), toSvgY(0.91)],
    [toSvgX(0.35), toSvgY(0.91)],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  const midLineY = toSvgY(0.49);
  const midLeftX = toSvgX(0.08 + (0.49 - 0.08) / (0.91 - 0.08) * (0.35 - 0.08));
  const midRightX = toSvgX(0.92);

  const centralTopX = toSvgX(0.5);
  const centralBotX = toSvgX(0.635);

  const ghostPolyline = showGhost ? buildPolyline(ghostPoints) : '';
  const livePolyline = buildPolyline(liveTrail);

  return (
    <div className="studio-panel relative flex h-full w-full flex-col overflow-hidden rounded-2xl p-1.5">
      <div className="flex items-center justify-between px-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => onExplain('ipa-map')}
          className="flex items-center gap-1 rounded-md text-[10px] font-semibold uppercase tracking-wider text-[#a8a29a] transition-colors hover:text-[#f3efea]"
        >
          <span>Vowel Map</span>
          <HelpCircle className="h-2.5 w-2.5 opacity-60" />
        </button>
        <span className="font-mono-num text-[10px] text-[#a8a29a]">
          {hasLiveDot && currentFrame?.nearestVowel
            ? `/${currentFrame.nearestVowel}/`
            : highPitchLocked
              ? '>350 Hz'
              : '—'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="h-full w-full flex-1 select-none"
        role="img"
        aria-label="Interactive American English IPA vowel quadrilateral"
      >
        <defs>
          <radialGradient id="ipa-rcolor-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f2b45b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f2b45b" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Axis labels */}
        <text
          x={toSvgX(0.08)}
          y={16}
          fill="#76716a"
          fontSize="10"
          fontWeight="600"
        >
          FRONT
        </text>
        <text
          x={toSvgX(0.92)}
          y={16}
          fill="#76716a"
          fontSize="10"
          fontWeight="600"
          textAnchor="end"
        >
          BACK
        </text>
        <text
          x={11}
          y={toSvgY(0.16)}
          fill="#76716a"
          fontSize="9"
          fontWeight="600"
          transform={`rotate(-90 11 ${toSvgY(0.16)})`}
          textAnchor="end"
        >
          HIGH
        </text>
        <text
          x={11}
          y={toSvgY(0.85)}
          fill="#76716a"
          fontSize="9"
          fontWeight="600"
          transform={`rotate(-90 11 ${toSvgY(0.85)})`}
        >
          LOW
        </text>

        {/* Trapezoid shell */}
        <polygon
          points={trapPath}
          fill="rgba(255,255,255,0.015)"
          stroke="rgba(243,239,234,0.2)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Subtle internal vowel zone guides */}
        <line
          x1={midLeftX}
          y1={midLineY}
          x2={midRightX}
          y2={midLineY}
          stroke="rgba(243,239,234,0.08)"
          strokeDasharray="3 4"
        />
        <line
          x1={centralTopX}
          y1={toSvgY(0.08)}
          x2={centralBotX}
          y2={toSvgY(0.91)}
          stroke="rgba(243,239,234,0.08)"
          strokeDasharray="3 4"
        />

        {/* Ghost overlay (previous or pinned take) */}
        {showGhost && ghostPoints.length > 0 && (
          <g opacity={0.55}>
            {ghostPolyline && (
              <polyline
                points={ghostPolyline}
                fill="none"
                stroke="#7fa7b8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="4 4"
              />
            )}
            {ghostPoints.map((pt, i) => (
              <circle
                key={`g-${i}`}
                cx={toSvgX(pt.x)}
                cy={toSvgY(pt.y)}
                r={2.8}
                fill="#7fa7b8"
                fillOpacity="0.6"
              />
            ))}
          </g>
        )}

        {/* 12 American English monophthong targets */}
        {IPA_VOWELS.map((v) => {
          const cx = toSvgX(v.x);
          const cy = toSvgY(v.y);
          const isTarget = targetVowels.includes(v.id);
          const isNearest = hasLiveDot && currentFrame?.nearestVowel === v.id;

          return (
            <g key={v.id}>
              {isTarget && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={17}
                  fill="rgba(94,194,154,0.14)"
                  stroke="#5ec29a"
                  strokeWidth="1.5"
                  className="ipa-target-pulse"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isNearest ? 4.5 : 3}
                fill={
                  isNearest
                    ? v.isRColored
                      ? '#f2b45b'
                      : '#5ec29a'
                    : isTarget
                      ? '#5ec29a'
                      : 'rgba(243,239,234,0.35)'
                }
              />
              <text
                x={cx}
                y={cy - 9}
                textAnchor="middle"
                fill={
                  isNearest || isTarget
                    ? '#f3efea'
                    : 'rgba(243,239,234,0.72)'
                }
                fontSize={isNearest ? '13' : '11.5'}
                fontWeight={isNearest || isTarget ? '700' : '500'}
              >
                {v.symbol.replaceAll('/', '')}
              </text>
              <text
                x={cx}
                y={cy + 14}
                textAnchor="middle"
                fill="rgba(168,162,154,0.68)"
                fontSize="8.5"
              >
                {v.example}
              </text>
            </g>
          );
        })}

        {/* Current take voiced steady-state cluster breadcrumbs */}
        {clusterPoints.map((pt, i) => (
          <circle
            key={`c-${i}`}
            cx={toSvgX(pt.x)}
            cy={toSvgY(pt.y)}
            r={3.5}
            fill={pt.rColor >= 0.5 ? '#f2b45b' : '#5ec29a'}
            fillOpacity={0.62}
            stroke="#141618"
            strokeWidth="0.7"
          />
        ))}

        {/* Live fading trail */}
        {livePolyline && (
          <polyline
            points={livePolyline}
            fill="none"
            stroke={rColor >= 0.5 ? '#f2b45b' : '#5ec29a'}
            strokeWidth="2.5"
            strokeOpacity="0.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Live dot with F3 r-coloring halo */}
        {hasLiveDot && (
          <g>
            {rColor > 0.2 && (
              <circle
                cx={liveX}
                cy={liveY}
                r={12 + rColor * 14}
                fill="url(#ipa-rcolor-glow)"
              />
            )}
            <circle
              cx={liveX}
              cy={liveY}
              r={10 + rColor * 4.5}
              fill="none"
              stroke={rColor >= 0.45 ? '#f2b45b' : '#5ec29a'}
              strokeWidth={1.6 + rColor * 2.2}
              strokeOpacity={0.55 + rColor * 0.4}
            />
            <circle
              cx={liveX}
              cy={liveY}
              r={5.8}
              fill={rColor >= 0.5 ? '#f2b45b' : '#f3efea'}
              stroke="#141618"
              strokeWidth="1.8"
            />
          </g>
        )}

        {/* High-pitch guardrail banner (>350 Hz) */}
        {highPitchLocked && (
          <g>
            <rect
              x={38}
              y={VB_H / 2 - 20}
              width={VB_W - 76}
              height={40}
              rx={10}
              fill="rgba(20,22,24,0.9)"
              stroke="rgba(242,180,91,0.55)"
              strokeWidth="1.2"
            />
            <text
              x={VB_W / 2}
              y={VB_H / 2 - 3}
              textAnchor="middle"
              fill="#f2b45b"
              fontSize="11"
              fontWeight="700"
            >
              High pitch ({Math.round(safeNum(currentFrame?.f0, 350))} Hz)
            </text>
            <text
              x={VB_W / 2}
              y={VB_H / 2 + 12}
              textAnchor="middle"
              fill="#f3efea"
              fontSize="9.5"
            >
              Using Clarity &amp; Posture gauges
            </text>
          </g>
        )}

        {/* Bottom tiny legend */}
        <g transform={`translate(${toSvgX(0.35)}, ${VB_H - 9})`}>
          <circle cx="0" cy="-3" r="3" fill="#5ec29a" />
          <text x="6" y="0" fill="#76716a" fontSize="8.5">
            Live
          </text>
          <circle cx="38" cy="-3" r="3" fill="#f2b45b" />
          <text x="44" y="0" fill="#76716a" fontSize="8.5">
            R-shape
          </text>
          {showGhost && (
            <>
              <circle cx="92" cy="-3" r="3" fill="#7fa7b8" />
              <text x="98" y="0" fill="#76716a" fontSize="8.5">
                Ghost
              </text>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
