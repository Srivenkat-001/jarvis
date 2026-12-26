import React from 'react';
import { MonitorUp, MonitorOff, History, ShieldCheck, Eraser } from 'lucide-react';
import { AppId } from '../types/skydive';
import { APP_LABELS } from '../data/initialDesktop';

interface TopBarProps {
  activeApp: AppId | null;
  screenSharing: boolean;
  macConnected: boolean;
  annotationCount: number;
  onToggleScreenShare: () => void;
  onClearAnnotations: () => void;
  onOpenHistory: () => void;
  onOpenPermissions: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeApp,
  screenSharing,
  macConnected,
  annotationCount,
  onToggleScreenShare,
  onClearAnnotations,
  onOpenHistory,
  onOpenPermissions,
}) => {
  return (
    <header className="fixed top-0 left-0 right-0 z-[70] h-9 px-4 flex items-center justify-between bg-white/75 backdrop-blur-xl border-b border-slate-900/8 text-[12.5px]">
      <div className="flex items-center gap-4 min-w-0">
        <span className="font-display font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Skydive
        </span>
        {activeApp && !screenSharing && (
          <span className="text-slate-600 font-medium whitespace-nowrap shrink-0">
            {APP_LABELS[activeApp]}
          </span>
        )}
        {screenSharing && (
          <span className="text-sky-700 font-medium whitespace-nowrap shrink-0">
            Live Screen Feed
          </span>
        )}
        {macConnected && (
          <span className="text-emerald-700 font-medium whitespace-nowrap shrink-0">
            Mac Connected
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {annotationCount > 0 && (
          <button
            type="button"
            data-skydive-id="topbar-clear-overlays"
            onClick={onClearAnnotations}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-900/6 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear Overlays ({annotationCount})
          </button>
        )}

        <button
          type="button"
          data-skydive-id="topbar-share-screen"
          onClick={onToggleScreenShare}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            screenSharing
              ? 'bg-sky-600 text-white hover:bg-sky-700'
              : 'text-slate-700 hover:bg-slate-900/6'
          }`}
        >
          {screenSharing ? <MonitorOff className="w-3.5 h-3.5" /> : <MonitorUp className="w-3.5 h-3.5" />}
          {screenSharing ? 'Stop Share' : 'Share Screen'}
        </button>

        <button
          type="button"
          data-skydive-id="topbar-activity"
          onClick={onOpenHistory}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-900/6 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <History className="w-3.5 h-3.5" />
          Activity
        </button>

        <button
          type="button"
          data-skydive-id="topbar-permissions"
          onClick={onOpenPermissions}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-900/6 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Permissions
        </button>
      </div>
    </header>
  );
};
