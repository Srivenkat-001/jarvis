import React, { useState } from 'react';
import { Square, Circle, Type as TypeIcon, Trash2 } from 'lucide-react';
import { VectorShape } from '../../types/skydive';

interface VectorAppProps {
  shapes: VectorShape[];
  onAddShape: (kind: VectorShape['kind']) => void;
  onUpdateShape: (id: string, patch: Partial<Omit<VectorShape, 'id'>>) => void;
  onDeleteShape: (id: string) => void;
}

const PALETTE = ['#0f172a', '#0284c7', '#38bdf8', '#10b981', '#f59e0b', '#f43f5e', '#f8fafc'];

export const VectorApp: React.FC<VectorAppProps> = ({
  shapes,
  onAddShape,
  onUpdateShape,
  onDeleteShape,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(shapes[2]?.id ?? null);
  const selected = shapes.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="flex flex-col h-full bg-slate-100/70">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200/80 bg-white shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-skydive-id="vector-add-rect"
            onClick={() => onAddShape('rect')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            Rect
          </button>
          <button
            type="button"
            data-skydive-id="vector-add-circle"
            onClick={() => onAddShape('circle')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <Circle className="w-3.5 h-3.5" />
            Circle
          </button>
          <button
            type="button"
            data-skydive-id="vector-add-text"
            onClick={() => onAddShape('text')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <TypeIcon className="w-3.5 h-3.5" />
            Text
          </button>
        </div>

        <span className="text-xs text-slate-400 tabular-nums">{shapes.length} layers</span>
      </div>

      {/* Canvas + Inspector */}
      <div className="flex flex-1 min-h-0">
        <div
          data-skydive-id="vector-canvas"
          onClick={() => setSelectedId(null)}
          className="flex-1 relative overflow-auto p-4"
          style={{
            backgroundImage: 'radial-gradient(rgba(100,116,139,0.2) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          <div className="relative w-[560px] h-[312px] mx-auto bg-white rounded-lg shadow-sm border border-slate-200/80 overflow-hidden">
            {shapes.map((shape) => {
              const isSelected = shape.id === selectedId;
              return (
                <div
                  key={shape.id}
                  data-skydive-id={`vector-${shape.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(shape.id);
                  }}
                  style={{
                    left: shape.x,
                    top: shape.y,
                    width: shape.width,
                    height: shape.height,
                    backgroundColor: shape.kind === 'text' ? 'transparent' : shape.fill,
                    color: shape.textColor,
                  }}
                  className={`absolute flex items-center justify-center text-center cursor-pointer select-none transition-shadow ${
                    shape.kind === 'circle' ? 'rounded-full' : shape.kind === 'rect' ? 'rounded-lg' : ''
                  } ${isSelected ? 'ring-2 ring-sky-500 ring-offset-2' : ''}`}
                >
                  <span
                    className={`${
                      shape.kind === 'text'
                        ? 'font-display text-2xl font-semibold tracking-tight text-left w-full'
                        : 'text-xs font-semibold px-2'
                    }`}
                  >
                    {shape.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right property rail */}
        <aside className="w-[178px] shrink-0 border-l border-slate-200/80 bg-white p-3.5 flex flex-col gap-3 text-xs">
          <div className="font-medium text-slate-800">Inspector</div>
          {selected ? (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-slate-500">Label</label>
                <input
                  type="text"
                  value={selected.label}
                  onChange={(e) => onUpdateShape(selected.id, { label: e.target.value })}
                  className="px-2 py-1.5 border border-slate-200 rounded-md text-slate-900 outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-500">Fill</label>
                <div className="flex flex-wrap gap-1.5">
                  {PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateShape(selected.id, selected.kind === 'text' ? { textColor: hex } : { fill: hex })
                      }
                      style={{ backgroundColor: hex }}
                      className="w-5 h-5 rounded border border-slate-300/80 cursor-pointer"
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onDeleteShape(selected.id);
                  setSelectedId(null);
                }}
                className="mt-auto inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Layer
              </button>
            </>
          ) : (
            <p className="text-slate-400 leading-relaxed">Select a shape on the canvas or ask Skydive to edit the layout.</p>
          )}
        </aside>
      </div>
    </div>
  );
};
