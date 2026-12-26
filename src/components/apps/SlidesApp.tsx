import React from 'react';
import { Plus } from 'lucide-react';
import { SlideItem } from '../../types/skydive';

interface SlidesAppProps {
  slides: SlideItem[];
  activeSlideId: string;
  onSelectSlide: (id: string) => void;
  onUpdateSlide: (slideId: string, patch: Partial<Omit<SlideItem, 'id'>>) => void;
  onAddSlide: () => void;
}

const ACCENT_STYLES: Record<SlideItem['accent'], { bar: string; surface: string; ink: string }> = {
  sky: { bar: 'bg-sky-600', surface: 'from-sky-50 via-white to-white', ink: 'text-sky-700' },
  slate: { bar: 'bg-slate-800', surface: 'from-slate-100 via-white to-white', ink: 'text-slate-700' },
  emerald: { bar: 'bg-emerald-600', surface: 'from-emerald-50 via-white to-white', ink: 'text-emerald-700' },
  amber: { bar: 'bg-amber-600', surface: 'from-amber-50 via-white to-white', ink: 'text-amber-700' },
};

export const SlidesApp: React.FC<SlidesAppProps> = ({
  slides,
  activeSlideId,
  onSelectSlide,
  onUpdateSlide,
  onAddSlide,
}) => {
  const activeSlide = slides.find((s) => s.id === activeSlideId) || slides[0];
  const theme = ACCENT_STYLES[activeSlide?.accent || 'sky'];

  return (
    <div className="flex flex-col h-full bg-slate-50/70">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200/80 bg-white shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-display font-semibold text-slate-900 text-[13px]">Q4 Review Deck</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{slides.length} slides</span>
        </div>

        <div className="flex items-center gap-2">
          {(['sky', 'slate', 'emerald', 'amber'] as const).map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Set slide accent to ${color}`}
              onClick={() => activeSlide && onUpdateSlide(activeSlide.id, { accent: color })}
              className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                ACCENT_STYLES[color].bar
              } ${activeSlide?.accent === color ? 'ring-2 ring-offset-2 ring-slate-400 scale-105' : 'opacity-70 hover:opacity-100'}`}
            />
          ))}
          <button
            type="button"
            data-skydive-id="slides-add-btn"
            onClick={onAddSlide}
            className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Slide
          </button>
        </div>
      </div>

      {/* Slide rail + Stage */}
      <div className="flex flex-1 min-h-0">
        <div className="w-[156px] shrink-0 border-r border-slate-200/80 bg-white p-2.5 flex flex-col gap-2 overflow-y-auto skydive-scroll">
          {slides.map((slide, idx) => {
            const active = slide.id === activeSlide?.id;
            return (
              <button
                key={slide.id}
                type="button"
                data-skydive-id={`slide-thumb-${slide.id}`}
                onClick={() => onSelectSlide(slide.id)}
                className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-500 bg-sky-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">0{idx + 1}</div>
                <div className="mt-1 text-[11px] font-medium text-slate-800 line-clamp-2 leading-tight">
                  {slide.title}
                </div>
              </button>
            );
          })}
        </div>

        {/* Canvas */}
        <div className="flex-1 p-5 flex items-center justify-center overflow-auto">
          {activeSlide && (
            <div
              data-skydive-id="slides-active-canvas"
              className={`w-full max-w-[560px] aspect-[16/10] rounded-xl border border-slate-200/90 bg-gradient-to-br ${theme.surface} shadow-sm p-7 flex flex-col justify-between overflow-hidden`}
            >
              <div>
                <div className={`w-10 h-1 rounded-full ${theme.bar} mb-4`} />
                <input
                  type="text"
                  data-skydive-id="slides-title-input"
                  value={activeSlide.title}
                  onChange={(e) => onUpdateSlide(activeSlide.id, { title: e.target.value })}
                  className="w-full bg-transparent outline-none font-display text-2xl font-semibold text-slate-900 tracking-tight"
                />
                <input
                  type="text"
                  value={activeSlide.subtitle}
                  onChange={(e) => onUpdateSlide(activeSlide.id, { subtitle: e.target.value })}
                  className={`mt-1 w-full bg-transparent outline-none text-xs font-medium ${theme.ink}`}
                />
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {activeSlide.bullets.map((bullet, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className={`mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${theme.bar}`} />
                    <input
                      type="text"
                      value={bullet}
                      onChange={(e) => {
                        const next = [...activeSlide.bullets];
                        next[i] = e.target.value;
                        onUpdateSlide(activeSlide.id, { bullets: next });
                      }}
                      className="flex-1 bg-transparent outline-none text-[13px] text-slate-700 leading-snug"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
