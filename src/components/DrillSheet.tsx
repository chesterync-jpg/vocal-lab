import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { IPA_VOWELS } from '../audio/vowelMap';
import type { DrillCard, IpaVowelId, TrainingMode } from '../types/vocal';

interface DrillSheetProps {
  open: boolean;
  mode: TrainingMode;
  drills: DrillCard[];
  activeDrillId: string;
  onSelect: (id: string) => void;
  onAddCustom: (prompt: string, title: string, targets: IpaVowelId[]) => void;
  onDeleteCustom: (id: string) => void;
  onClose: () => void;
}

export function DrillSheet({
  open,
  mode,
  drills,
  activeDrillId,
  onSelect,
  onAddCustom,
  onDeleteCustom,
  onClose,
}: DrillSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [selectedTargets, setSelectedTargets] = useState<IpaVowelId[]>([]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const toggleVowel = (id: IpaVowelId) => {
    setSelectedTargets((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id].slice(0, 4),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = customPrompt.trim();
    if (!text) return;
    onAddCustom(
      text,
      customTitle.trim() || 'Custom Phrase',
      selectedTargets,
    );
    setCustomPrompt('');
    setCustomTitle('');
    setSelectedTargets([]);
  };

  const modeLabel =
    mode === 'deep'
      ? 'Deep Low Placement'
      : mode === 'projection'
        ? 'Strain-Free Projection'
        : 'Tension-Free High Clarity';

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#f3efea]">
            Quick Practice Cards
          </h2>
          <p className="text-[11px] text-[#a8a29a]">{modeLabel}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close practice cards"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-white/5 hover:text-[#f3efea]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {drills.map((d) => {
          const active = d.id === activeDrillId;
          return (
            <div
              key={d.id}
              className={`flex items-start gap-2 rounded-xl border p-2.5 transition-colors ${
                active
                  ? 'border-[#5ec29a]/50 bg-[#5ec29a]/10'
                  : 'border-white/10 bg-[#25292e]/60 hover:bg-[#25292e]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelect(d.id);
                  onClose();
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#f3efea]">
                    {d.prompt}
                  </span>
                  {d.isCustom && (
                    <span className="rounded bg-[#f2b45b]/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#f2b45b]">
                      Custom
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[#a8a29a]">{d.hint}</p>
                {d.targetVowels.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {d.targetVowels.map((v) => (
                      <span
                        key={v}
                        className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-[#5ec29a]"
                      >
                        /{v}/
                      </span>
                    ))}
                  </div>
                )}
              </button>
              {d.isCustom && (
                <button
                  type="button"
                  onClick={() => onDeleteCustom(d.id)}
                  aria-label={`Delete ${d.title}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-[#e8715f]/15 hover:text-[#e8715f]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <form
          onSubmit={handleSubmit}
          className="mt-3 space-y-2 rounded-xl border border-dashed border-white/15 bg-[#141618]/60 p-3"
        >
          <p className="text-xs font-semibold text-[#f3efea]">
            Add custom phrase (saved locally)
          </p>
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            maxLength={80}
            placeholder="e.g., Calm dark harbor at dawn"
            className="w-full rounded-lg border border-white/10 bg-[#1d2024] px-3 py-2 text-xs text-[#f3efea] placeholder:text-[#76716a] focus:border-[#5ec29a] focus:outline-none"
          />
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            maxLength={32}
            placeholder="Short label (optional)"
            className="w-full rounded-lg border border-white/10 bg-[#1d2024] px-3 py-1.5 text-xs text-[#f3efea] placeholder:text-[#76716a] focus:border-[#5ec29a] focus:outline-none"
          />
          <div>
            <p className="mb-1 text-[10px] text-[#a8a29a]">
              Highlight target IPA vowels (up to 4):
            </p>
            <div className="flex flex-wrap gap-1">
              {IPA_VOWELS.map((v) => {
                const picked = selectedTargets.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVowel(v.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      picked
                        ? 'bg-[#5ec29a] text-[#141618]'
                        : 'bg-[#1d2024] text-[#a8a29a] ring-1 ring-white/10 hover:text-[#f3efea]'
                    }`}
                  >
                    {v.symbol}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="submit"
            disabled={!customPrompt.trim()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#5ec29a] px-3 py-2 text-xs font-semibold text-[#141618] transition-opacity disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Save &amp; Select Phrase
          </button>
        </form>
      </div>
    </dialog>
  );
}
