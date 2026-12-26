import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, AudioLines, ArrowUp, Square, Play, PhoneOff, Loader2 } from 'lucide-react';
import { AgentMode, AgentStatus } from '../types/skydive';
import { QUICK_PROMPTS } from '../data/initialDesktop';

interface SkydiveBarProps {
  mode: AgentMode;
  status: AgentStatus;
  voiceConnected: boolean;
  voiceConnecting: boolean;
  isMuted: boolean;
  audioLevel: number;
  wakeWordEnabled: boolean;
  wakeWordActive: boolean;
  wakePulse: number;
  caption: string;
  error: string | null;
  onModeChange: (mode: AgentMode) => void;
  onSubmitPrompt: (text: string) => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleWakeWord: () => void;
  onStop: () => void;
  onResume: () => void;
  onClearError: () => void;
}

const BARS = [0.35, 0.7, 1.0, 0.65, 0.9, 0.5, 0.3];

export const SkydiveBar: React.FC<SkydiveBarProps> = ({
  mode,
  status,
  voiceConnected,
  voiceConnecting,
  isMuted,
  audioLevel,
  wakeWordEnabled,
  wakeWordActive,
  wakePulse,
  caption,
  error,
  onModeChange,
  onSubmitPrompt,
  onToggleVoice,
  onToggleMute,
  onToggleWakeWord,
  onStop,
  onResume,
  onClearError,
}) => {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [awakeFlash, setAwakeFlash] = useState(false);

  useEffect(() => {
    if (wakePulse === 0) return;
    setAwakeFlash(true);
    inputRef.current?.focus();
    const t = window.setTimeout(() => setAwakeFlash(false), 1600);
    return () => window.clearTimeout(t);
  }, [wakePulse]);

  const isBusy = status === 'thinking' || status === 'acting' || status === 'guiding';
  const isPaused = status === 'paused';

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSubmitPrompt(trimmed);
    setInput('');
  };

  return (
    <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-[72] flex flex-col items-center gap-2 w-full max-w-[680px] px-4 pointer-events-none">
      {/* Live caption / steering message */}
      {(error || caption) && (
        <div
          className={`pointer-events-auto max-w-[600px] px-3.5 py-2 rounded-xl text-xs leading-snug shadow-md backdrop-blur-md border flex items-center gap-2.5 ${
            error
              ? 'bg-rose-950/92 text-rose-100 border-rose-500/40'
              : 'bg-slate-900/86 text-slate-100 border-white/12'
          }`}
        >
          <span className="line-clamp-2">{error || caption}</span>
          {error && (
            <button
              type="button"
              onClick={onClearError}
              className="text-rose-200 hover:text-white underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Subtle quick-start prompts when idle */}
      {!voiceConnected && !isBusy && !isPaused && !caption && !error && (
        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap justify-center">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.label}
              type="button"
              onClick={() => onSubmitPrompt(qp.prompt)}
              className="px-3 py-1 text-[11.5px] font-medium text-slate-700 bg-white/80 hover:bg-white backdrop-blur-md border border-white/90 rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {qp.label}
            </button>
          ))}
        </div>
      )}

      {/* Primary Floating Skydive / Jarvis Island */}
      <form
        onSubmit={handleSubmit}
        className={`pointer-events-auto w-full flex items-center gap-2 p-2 rounded-2xl bg-slate-950/92 backdrop-blur-xl border shadow-[0_22px_50px_-14px_rgba(15,23,42,0.55)] text-white transition-all duration-200 ${
          awakeFlash ? 'border-sky-400 ring-2 ring-sky-400/50 scale-[1.01]' : 'border-white/15'
        }`}
      >
        {/* Voice / Waveform trigger */}
        <button
          type="button"
          data-skydive-id="bar-voice-btn"
          onClick={() => (voiceConnected ? onToggleMute() : onToggleVoice())}
          title={voiceConnected ? (isMuted ? 'Unmute microphone' : 'Mute microphone') : 'Start live voice'}
          className={`flex items-center justify-center h-10 px-3 rounded-xl transition-colors shrink-0 cursor-pointer ${
            voiceConnected
              ? isMuted
                ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                : 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
              : 'bg-white/10 text-white hover:bg-white/18'
          }`}
        >
          {voiceConnecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : voiceConnected ? (
            isMuted ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <div className="flex items-center gap-[3px] h-4" aria-label="Listening waveform">
                {BARS.map((weight, idx) => {
                  const h = Math.max(4, Math.min(16, 4 + audioLevel * 18 * weight));
                  return (
                    <span
                      key={idx}
                      style={{ height: `${h}px` }}
                      className="w-[2.5px] rounded-full bg-sky-300 transition-[height] duration-75"
                    />
                  );
                })}
              </div>
            )
          ) : (
            <AudioLines className="w-4 h-4" />
          )}
        </button>

        {/* Text prompt input */}
        <input
          ref={inputRef}
          type="text"
          data-skydive-id="bar-prompt-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            voiceConnected
              ? 'Listening… or type to steer mid-task'
              : wakeWordEnabled
              ? 'Say "Hey Jarvis" or type a command…'
              : mode === 'guide'
              ? 'Ask Jarvis where to click or what to do…'
              : 'Tell Jarvis what to do across your apps…'
          }
          className="flex-1 min-w-0 h-10 px-2 bg-transparent text-[13.5px] text-white placeholder:text-slate-400 outline-none"
        />

        {/* Mode Segmented Toggle: Act vs Guide */}
        <div
          role="group"
          aria-label="Control mode"
          className="hidden sm:flex items-center p-0.5 rounded-lg bg-white/10 shrink-0"
        >
          <button
            type="button"
            data-skydive-id="bar-mode-act"
            onClick={() => onModeChange('act')}
            className={`px-2.5 py-1.5 text-[11.5px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'act' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-300 hover:text-white'
            }`}
          >
            Act
          </button>
          <button
            type="button"
            data-skydive-id="bar-mode-guide"
            onClick={() => onModeChange('guide')}
            className={`px-2.5 py-1.5 text-[11.5px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'guide' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-300 hover:text-white'
            }`}
          >
            Guide
          </button>
        </div>

        {/* Stop / Resume / Send */}
        {isPaused ? (
          <button
            type="button"
            onClick={onResume}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Resume
          </button>
        ) : isBusy ? (
          <button
            type="button"
            onClick={onStop}
            title="Stop immediately (Esc)"
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send command"
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 transition-colors shrink-0 cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}

        {/* Disconnect live voice button */}
        {voiceConnected && (
          <button
            type="button"
            onClick={onToggleVoice}
            title="End live voice session"
            aria-label="End live voice session"
            className="flex items-center justify-center w-9 h-10 rounded-xl bg-white/10 hover:bg-rose-500/80 text-slate-200 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        )}
      </form>

      {/* Wake word / live voice hint */}
      {voiceConnected ? (
        <div className="pointer-events-auto flex items-center gap-2 text-[11px] text-slate-700 bg-white/75 backdrop-blur-md px-3 py-0.5 rounded-md border border-white/80">
          <Mic className="w-3 h-3 text-sky-600" />
          <span>{isMuted ? 'Microphone muted' : 'Live voice active — interrupt anytime by speaking or typing'}</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={onToggleWakeWord}
          className="pointer-events-auto inline-flex items-center gap-1.5 text-[11px] text-slate-700 hover:text-slate-950 bg-white/72 hover:bg-white/90 backdrop-blur-md px-2.5 py-0.5 rounded-md border border-white/80 transition-colors cursor-pointer"
        >
          <Mic className={`w-3 h-3 ${wakeWordActive ? 'text-sky-600' : 'text-slate-400'}`} />
          <span>
            {wakeWordEnabled
              ? wakeWordActive
                ? 'Hands-free wake word on · Say "Hey Jarvis"'
                : 'Wake word enabled · Click to toggle'
              : 'Wake word off · Click to listen for "Hey Jarvis"'}
          </span>
        </button>
      )}
    </div>
  );
};
