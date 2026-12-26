import React from 'react';
import { X, Undo2, Trash2 } from 'lucide-react';
import { HistoryEntry } from '../types/skydive';
import { APP_LABELS } from '../data/initialDesktop';

interface ActivityDrawerProps {
  open: boolean;
  entries: HistoryEntry[];
  canUndo: boolean;
  onClose: () => void;
  onUndo: () => void;
  onClear: () => void;
}

export const ActivityDrawer: React.FC<ActivityDrawerProps> = ({
  open,
  entries,
  canUndo,
  onClose,
  onUndo,
  onClear,
}) => {
  if (!open) return null;

  return (
    <aside className="fixed top-9 right-0 bottom-0 w-[330px] z-[76] bg-white/95 backdrop-blur-xl border-l border-slate-200/90 shadow-2xl flex flex-col">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/80">
        <h2 className="font-display text-sm font-semibold text-slate-900">Activity Feed</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close activity"
          className="p-1 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/60">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-45 rounded-md cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
          Undo Last Change
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={entries.length === 0}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      <div className="flex-1 overflow-y-auto skydive-scroll divide-y divide-slate-100">
        {entries.length === 0 ? (
          <div className="p-6 text-xs text-slate-400 leading-relaxed">
            Actions, annotations, voice prompts, and manual overrides will appear here as Skydive works.
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900 leading-snug">{entry.summary}</span>
                <span className="text-[10.5px] font-mono text-slate-400 tabular-nums shrink-0">
                  {entry.timestamp}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                <span className="capitalize">{entry.kind}</span>
                {entry.app && (
                  <>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span>{APP_LABELS[entry.app]}</span>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
