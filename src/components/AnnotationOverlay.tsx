import React, { useEffect, useState } from 'react';
import { AnnotationItem } from '../types/skydive';

interface ResolvedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function resolveTarget(
  targetId: string | undefined,
  normX: number | undefined,
  normY: number | undefined,
  normW: number | undefined,
  normH: number | undefined
): ResolvedRect | null {
  if (targetId) {
    const el = document.querySelector(`[data-skydive-id="${CSS.escape(targetId)}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      }
    }
  }
  if (typeof normX === 'number' && typeof normY === 'number') {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = typeof normW === 'number' ? (normW / 1000) * vw : 120;
    const h = typeof normH === 'number' ? (normH / 1000) * vh : 48;
    const cx = (normX / 1000) * vw;
    const cy = (normY / 1000) * vh;
    return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
  }
  return null;
}

interface AnnotationOverlayProps {
  annotations: AnnotationItem[];
  onDismiss: (id: string) => void;
}

export const AnnotationOverlay: React.FC<AnnotationOverlayProps> = ({ annotations, onDismiss }) => {
  const [, setTick] = useState(0);

  // Periodically re-sync overlay positions when windows drag or scroll
  useEffect(() => {
    if (annotations.length === 0) return;
    const bump = () => setTick((t) => t + 1);
    const id = window.setInterval(bump, 220);
    window.addEventListener('resize', bump);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', bump);
    };
  }, [annotations.length]);

  if (annotations.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[58] pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full">
        <defs>
          <marker
            id="skydive-arrow-sky"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="5"
            orient="auto"
          >
            <path d="M1,1 L8,5 L1,9 Z" fill="#0284c7" />
          </marker>
          <marker
            id="skydive-arrow-rose"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="5"
            orient="auto"
          >
            <path d="M1,1 L8,5 L1,9 Z" fill="#e11d48" />
          </marker>
        </defs>

        {annotations.map((ann) => {
          const stroke = ann.color || '#0284c7';
          const isRose = stroke.toLowerCase().includes('e11') || stroke.toLowerCase().includes('f43') || stroke.toLowerCase().includes('dc2');

          if (ann.kind === 'circle') {
            const rect = resolveTarget(ann.targetId, ann.x, ann.y, ann.width, ann.height);
            if (!rect) return null;
            const cx = rect.x + rect.width / 2;
            const cy = rect.y + rect.height / 2;
            const rx = Math.max(30, rect.width / 2 + 12);
            const ry = Math.max(22, rect.height / 2 + 9);
            return (
              <ellipse
                key={ann.id}
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill={stroke}
                fillOpacity={0.07}
                stroke={stroke}
                strokeWidth={2.5}
                className="annotation-draw"
              />
            );
          }

          if (ann.kind === 'box') {
            const rect = resolveTarget(ann.targetId, ann.x, ann.y, ann.width, ann.height);
            if (!rect) return null;
            return (
              <rect
                key={ann.id}
                x={rect.x - 6}
                y={rect.y - 6}
                width={rect.width + 12}
                height={rect.height + 12}
                rx={10}
                fill={stroke}
                fillOpacity={0.08}
                stroke={stroke}
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            );
          }

          if (ann.kind === 'arrow') {
            const fromRect = resolveTarget(ann.targetId, ann.x, ann.y, 20, 20);
            const toRect = resolveTarget(ann.toTargetId, ann.toX, ann.toY, 20, 20);
            if (!fromRect && !toRect) return null;
            const start = fromRect
              ? { x: fromRect.x + fromRect.width / 2, y: fromRect.y + fromRect.height / 2 }
              : { x: (toRect!.x) - 110, y: toRect!.y - 50 };
            const end = toRect
              ? { x: toRect.x + toRect.width / 2, y: toRect.y + toRect.height / 2 }
              : { x: start.x + 110, y: start.y + 50 };
            const midX = (start.x + end.x) / 2;
            const midY = Math.min(start.y, end.y) - 42;
            const d = `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y}`;
            return (
              <path
                key={ann.id}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={2.75}
                strokeLinecap="round"
                markerEnd={isRose ? 'url(#skydive-arrow-rose)' : 'url(#skydive-arrow-sky)'}
                className="annotation-draw"
              />
            );
          }
          return null;
        })}
      </svg>

      {/* Callout text labels */}
      {annotations.map((ann) => {
        if (!ann.label) return null;
        const rect =
          ann.kind === 'arrow'
            ? resolveTarget(ann.toTargetId ?? ann.targetId, ann.toX ?? ann.x, ann.toY ?? ann.y, 24, 24)
            : resolveTarget(ann.targetId, ann.x, ann.y, ann.width, ann.height);
        if (!rect) return null;

        const left = Math.max(16, Math.min(window.innerWidth - 260, rect.x + rect.width / 2 - 90));
        const top = rect.y > 96 ? rect.y - 44 : rect.y + rect.height + 12;

        return (
          <button
            key={`${ann.id}-label`}
            type="button"
            onClick={() => onDismiss(ann.id)}
            style={{ transform: `translate3d(${left}px, ${top}px, 0)` }}
            className="callout-pop pointer-events-auto fixed top-0 left-0 max-w-[240px] px-3 py-1.5 rounded-lg bg-slate-900/92 text-white text-xs font-medium shadow-lg border border-white/15 backdrop-blur-sm text-left leading-snug cursor-pointer hover:bg-slate-800"
            title="Click to dismiss annotation"
          >
            {ann.label}
          </button>
        );
      })}
    </div>
  );
};
