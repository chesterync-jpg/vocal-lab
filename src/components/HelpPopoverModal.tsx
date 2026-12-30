import { useEffect, useRef, useState } from 'react';
import { BookOpen, Sparkles, X } from 'lucide-react';
import {
  HELP_TOPICS,
  HELP_TOPIC_LIST,
  PLACEMENT_TYPES,
  type HelpTopicId,
} from '../data/glossary';

interface HelpPopoverModalProps {
  open: boolean;
  topicId: HelpTopicId | null;
  onSelectTopic: (id: HelpTopicId | null) => void;
  onClose: () => void;
}

export function HelpPopoverModal({
  open,
  topicId,
  onSelectTopic,
  onClose,
}: HelpPopoverModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [guideTab, setGuideTab] = useState<'terms' | 'placements'>('terms');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const activeTopic = topicId ? HELP_TOPICS[topicId] : null;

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
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-[#f3efea]">
            {activeTopic ? activeTopic.title : 'Vocal Guide'}
          </h2>
          <p className="truncate text-[11px] text-[#a8a29a]">
            {activeTopic
              ? activeTopic.techLabel
              : 'Plain-English decoder & vocal placement types'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close guide"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-white/5 hover:text-[#f3efea]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {activeTopic ? (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#a8a29a]">
              What it means
            </p>
            <p className="text-[13px] leading-relaxed text-[#f3efea]">
              {activeTopic.summary}
            </p>
          </div>

          <div className="rounded-xl border border-[#5ec29a]/35 bg-[#5ec29a]/10 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5ec29a]">
              What to aim for
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#e8e3dc]">
              {activeTopic.whatToAimFor}
            </p>
          </div>

          {activeTopic.tip && (
            <div className="flex items-start gap-2 rounded-xl border border-[#f2b45b]/30 bg-[#f2b45b]/10 p-3">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f2b45b]" />
              <p className="text-xs leading-relaxed text-[#e8e3dc]">
                {activeTopic.tip}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setGuideTab('terms');
                onSelectTopic(null);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#25292e] px-3 py-2.5 text-xs font-semibold text-[#f3efea] hover:bg-[#2e333a]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#5ec29a]" />
              Full Guide &amp; Placements
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#5ec29a] px-4 py-2.5 text-xs font-bold text-[#141618]"
            >
              Got it
            </button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 gap-1 border-b border-white/10 px-4 py-2">
            <button
              type="button"
              onClick={() => setGuideTab('terms')}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                guideTab === 'terms'
                  ? 'bg-[#2a2f35] text-[#f3efea]'
                  : 'text-[#a8a29a] hover:text-[#f3efea]'
              }`}
            >
              Meters &amp; Terms
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('placements')}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                guideTab === 'placements'
                  ? 'bg-[#2a2f35] text-[#f3efea]'
                  : 'text-[#a8a29a] hover:text-[#f3efea]'
              }`}
            >
              Vocal Placements
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
            {guideTab === 'terms'
              ? HELP_TOPIC_LIST.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className="w-full rounded-xl border border-white/10 bg-[#25292e]/65 p-3 text-left transition-colors hover:border-[#5ec29a]/40 hover:bg-[#25292e]"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-[#f3efea]">
                        {topic.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#5ec29a]">
                        {topic.techLabel.split(' · ')[0]}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#a8a29a]">
                      {topic.summary}
                    </p>
                  </button>
                ))
              : PLACEMENT_TYPES.map((p) => {
                  const tagCls =
                    p.tone === 'sage'
                      ? 'bg-[#5ec29a]/15 text-[#5ec29a]'
                      : p.tone === 'amber'
                        ? 'bg-[#f2b45b]/15 text-[#f2b45b]'
                        : p.tone === 'coral'
                          ? 'bg-[#e8715f]/18 text-[#e8715f]'
                          : 'bg-[#7fa7b8]/18 text-[#7fa7b8]';
                  return (
                    <div
                      key={p.name}
                      className="space-y-1.5 rounded-xl border border-white/10 bg-[#25292e]/65 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f3efea]">
                          {p.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${tagCls}`}
                        >
                          {p.tag}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#d6d0c7]">
                        <span className="font-semibold text-[#f3efea]">
                          Feels like:{' '}
                        </span>
                        {p.feelsLike}
                      </p>
                      <p className="text-[11px] leading-relaxed text-[#d6d0c7]">
                        <span className="font-semibold text-[#f3efea]">
                          Sounds like:{' '}
                        </span>
                        {p.soundsLike}
                      </p>
                      <p className="text-[11px] leading-relaxed text-[#a8a29a]">
                        <span className="font-semibold text-[#5ec29a]">
                          On this app:{' '}
                        </span>
                        {p.appCue}
                      </p>
                    </div>
                  );
                })}
          </div>
        </div>
      )}
    </dialog>
  );
}
