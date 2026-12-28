import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DrillCard } from '../types/vocal';

interface DrillPillProps {
  drill: DrillCard;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onOpenSheet: () => void;
}

export function DrillPill({
  drill,
  index,
  total,
  onPrev,
  onNext,
  onOpenSheet,
}: DrillPillProps) {
  const startXRef = useRef<number | null>(null);
  const swipedRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent) => {
    startXRef.current = e.clientX;
    swipedRef.current = false;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (startXRef.current === null) return;
    const dx = e.clientX - startXRef.current;
    startXRef.current = null;
    if (Math.abs(dx) >= 36) {
      swipedRef.current = true;
      if (dx < 0) onNext();
      else onPrev();
    }
  };

  return (
    <div
      className="studio-panel flex min-h-[42px] shrink-0 items-center justify-between gap-1 rounded-xl px-1.5 py-1 touch-pan-y select-none"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        startXRef.current = null;
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPrev();
        }}
        aria-label="Previous practice prompt"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-white/5 hover:text-[#f3efea]"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => {
          if (!swipedRef.current) onOpenSheet();
        }}
        className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1.5 py-0.5 text-left hover:bg-white/5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold leading-tight text-[#f3efea]">
              {drill.prompt}
            </span>
          </div>
          <p className="truncate text-[10px] leading-tight text-[#a8a29a]">
            {drill.title} · {index + 1}/{total}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {drill.targetVowels.slice(0, 3).map((v) => (
            <span
              key={v}
              className="rounded-md bg-[#5ec29a]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#5ec29a]"
            >
              /{v}/
            </span>
          ))}
        </div>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onNext();
        }}
        aria-label="Next practice prompt"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-white/5 hover:text-[#f3efea]"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
