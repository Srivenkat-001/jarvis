import React, { useRef } from 'react';
import { Minus, X, Maximize2, Minimize2 } from 'lucide-react';
import { AppId, WindowState } from '../types/skydive';

interface DesktopWindowProps {
  win: WindowState;
  isActive: boolean;
  onFocus: (id: AppId) => void;
  onClose: (id: AppId) => void;
  onMinimize: (id: AppId) => void;
  onToggleMaximize: (id: AppId) => void;
  onMove: (id: AppId, x: number, y: number) => void;
  aiActiveApp: AppId | null;
  children: React.ReactNode;
}

export const DesktopWindow: React.FC<DesktopWindowProps> = ({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  aiActiveApp,
  children,
}) => {
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  if (!win.isOpen || win.isMinimized) return null;

  const isControlled = aiActiveApp === win.id;
  const isMax = Boolean(win.isMaximized);

  const handlePointerDownHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMax) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMoveHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || isMax) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = Math.max(8, Math.min(window.innerWidth - 220, dragRef.current.origX + dx));
    const nextY = Math.max(42, Math.min(window.innerHeight - 150, dragRef.current.origY + dy));
    onMove(win.id, nextX, nextY);
  };

  const handlePointerUpHeader = () => {
    dragRef.current = null;
  };

  const style: React.CSSProperties = isMax
    ? {
        transform: 'translate3d(12px, 44px, 0)',
        width: 'calc(100vw - 24px)',
        height: 'calc(100vh - 210px)',
        zIndex: win.zIndex,
      }
    : {
        transform: `translate3d(${win.x}px, ${win.y}px, 0)`,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  return (
    <section
      data-skydive-window={win.id}
      onMouseDown={() => onFocus(win.id)}
      style={style}
      className={`fixed top-0 left-0 flex flex-col rounded-xl bg-white/95 backdrop-blur-md border transition-shadow duration-150 overflow-hidden ${
        isControlled
          ? 'border-sky-500 ring-2 ring-sky-400/35 shadow-[0_22px_50px_-14px_rgba(2,132,199,0.28)]'
          : isActive
          ? 'border-slate-300/90 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.28)]'
          : 'border-slate-200/90 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.18)]'
      }`}
    >
      {/* Window chrome */}
      <div
        onPointerDown={handlePointerDownHeader}
        onPointerMove={handlePointerMoveHeader}
        onPointerUp={handlePointerUpHeader}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest('button')) onToggleMaximize(win.id);
        }}
        className={`flex items-center justify-between h-10 px-3.5 shrink-0 border-b ${
          isMax ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        } ${isActive ? 'bg-slate-50/95 border-slate-200/80' : 'bg-slate-50/70 border-slate-200/60'}`}
      >
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-skydive-id={`win-close-${win.id}`}
            aria-label={`Close ${win.title}`}
            title="Close window"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onClose(win.id);
            }}
            className="w-3.5 h-3.5 rounded-full bg-rose-400 hover:bg-rose-500 flex items-center justify-center text-rose-950/0 hover:text-rose-950/85 transition-colors cursor-pointer"
          >
            <X className="w-2.5 h-2.5" strokeWidth={2.75} />
          </button>
          <button
            type="button"
            data-skydive-id={`win-minimize-${win.id}`}
            aria-label={`Minimize ${win.title}`}
            title="Minimize window"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onMinimize(win.id);
            }}
            className="w-3.5 h-3.5 rounded-full bg-amber-400 hover:bg-amber-500 flex items-center justify-center text-amber-950/0 hover:text-amber-950/85 transition-colors cursor-pointer"
          >
            <Minus className="w-2.5 h-2.5" strokeWidth={2.75} />
          </button>
          <button
            type="button"
            data-skydive-id={`win-maximize-${win.id}`}
            aria-label={isMax ? `Restore ${win.title}` : `Maximize ${win.title}`}
            title={isMax ? 'Restore window' : 'Maximize window'}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize(win.id);
            }}
            className="w-3.5 h-3.5 rounded-full bg-emerald-400 hover:bg-emerald-500 flex items-center justify-center text-emerald-950/0 hover:text-emerald-950/85 transition-colors cursor-pointer"
          >
            {isMax ? (
              <Minimize2 className="w-2 h-2" strokeWidth={2.75} />
            ) : (
              <Maximize2 className="w-2 h-2" strokeWidth={2.75} />
            )}
          </button>
        </div>

        <h2
          className={`text-[13px] font-medium truncate max-w-[300px] ${
            isActive ? 'text-slate-800' : 'text-slate-500'
          }`}
        >
          {win.title}
        </h2>

        <div className="w-16 flex justify-end">
          {isControlled && (
            <span className="text-[11px] font-medium text-sky-700 whitespace-nowrap shrink-0">
              Skydive
            </span>
          )}
        </div>
      </div>

      {/* App body */}
      <div className="flex-1 min-h-0 flex flex-col bg-white">{children}</div>
    </section>
  );
};
