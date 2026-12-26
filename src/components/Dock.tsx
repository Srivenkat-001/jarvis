import React from 'react';
import { Table2, Mail, Presentation, FileText, Shapes, Globe } from 'lucide-react';
import { AppId, WindowState } from '../types/skydive';
import { APP_LABELS } from '../data/initialDesktop';

interface DockProps {
  windows: Record<AppId, WindowState>;
  activeApp: AppId | null;
  onOpenApp: (id: AppId) => void;
}

const APP_ICONS: Record<AppId, React.ComponentType<{ className?: string }>> = {
  sheets: Table2,
  mail: Mail,
  slides: Presentation,
  notes: FileText,
  vector: Shapes,
  browser: Globe,
};

const APP_TINTS: Record<AppId, string> = {
  sheets: 'bg-emerald-600 text-white',
  mail: 'bg-sky-600 text-white',
  slides: 'bg-amber-500 text-white',
  notes: 'bg-slate-800 text-white',
  vector: 'bg-indigo-600 text-white',
  browser: 'bg-cyan-600 text-white',
};

const ORDER: AppId[] = ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'];

export const Dock: React.FC<DockProps> = ({ windows, activeApp, onOpenApp }) => {
  return (
    <nav
      aria-label="Desktop applications"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[65] flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/75 backdrop-blur-xl border border-white/80 shadow-[0_14px_38px_-12px_rgba(15,23,42,0.22)]"
    >
      {ORDER.map((id) => {
        const Icon = APP_ICONS[id];
        const win = windows[id];
        const isActive = activeApp === id && win.isOpen && !win.isMinimized;
        return (
          <button
            key={id}
            type="button"
            data-skydive-id={`dock-${id}`}
            title={APP_LABELS[id]}
            onClick={() => onOpenApp(id)}
            className="group relative flex flex-col items-center px-1 cursor-pointer focus-visible:outline-none"
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:-translate-y-1 ${
                APP_TINTS[id]
              } ${isActive ? 'ring-2 ring-slate-900/25 ring-offset-2 ring-offset-white/80' : ''}`}
            >
              <Icon className="w-[18px] h-[18px]" />
            </div>
            <span
              className={`mt-1 w-1 h-1 rounded-full transition-opacity ${
                win.isOpen ? 'bg-slate-700 opacity-100' : 'opacity-0'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
};
