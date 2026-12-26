import React from 'react';

interface AICursorProps {
  visible: boolean;
  x: number;
  y: number;
  clicking: boolean;
  label: string;
}

export const AICursor: React.FC<AICursorProps> = ({ visible, x, y, clicking, label }) => {
  if (!visible) return null;

  return (
    <div
      style={{
        transform: `translate3d(${x}px, ${y}px, 0)`,
        transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="fixed top-0 left-0 z-[80] pointer-events-none"
    >
      {clicking && (
        <span className="cursor-ripple absolute top-0 left-0 w-10 h-10 rounded-full border-2 border-sky-500 bg-sky-400/20" />
      )}

      {/* Sleek pointer SVG */}
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        className="drop-shadow-[0_4px_10px_rgba(2,132,199,0.45)]"
      >
        <path
          d="M4.5 3.5L19.5 11.2L12.6 13.4L9.8 20.5L4.5 3.5Z"
          fill="#0284c7"
          stroke="#ffffff"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>

      {label && (
        <div className="ml-4 -mt-1 px-2.5 py-1 rounded-md bg-slate-900/92 text-white text-[11px] font-medium whitespace-nowrap shadow-md border border-white/10">
          {label}
        </div>
      )}
    </div>
  );
};
