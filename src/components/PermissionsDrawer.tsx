import React, { useState } from 'react';
import { X, Mic, MonitorUp, MousePointerClick, Laptop } from 'lucide-react';
import { AppId, PermissionsState } from '../types/skydive';
import { APP_LABELS } from '../data/initialDesktop';

interface PermissionsDrawerProps {
  open: boolean;
  permissions: PermissionsState;
  wakeWordSupported: boolean;
  wakeWordActive: boolean;
  wakeWordDenied: boolean;
  macConnected: boolean;
  macOpenApps: string[];
  macError: string | null;
  onConnectMac: (token: string) => void;
  onDisconnectMac: () => void;
  onRefreshMacApps: () => void;
  onClose: () => void;
  onToggleAppPermission: (app: AppId) => void;
  onToggleMouseOverride: () => void;
  onToggleAutoClear: () => void;
  onToggleWakeWord: () => void;
  onRequestVoice: () => void;
  onRequestScreen: () => void;
}

const APPS: AppId[] = ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'];

export const PermissionsDrawer: React.FC<PermissionsDrawerProps> = ({
  open,
  permissions,
  wakeWordSupported,
  wakeWordActive,
  wakeWordDenied,
  macConnected,
  macOpenApps,
  macError,
  onConnectMac,
  onDisconnectMac,
  onRefreshMacApps,
  onClose,
  onToggleAppPermission,
  onToggleMouseOverride,
  onToggleAutoClear,
  onToggleWakeWord,
  onRequestVoice,
  onRequestScreen,
}) => {
  const [token, setToken] = useState('');

  if (!open) return null;

  return (
    <aside className="fixed top-9 right-0 bottom-0 w-[336px] z-[76] bg-white/95 backdrop-blur-xl border-l border-slate-200/90 shadow-2xl flex flex-col">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/80">
        <h2 className="font-display text-sm font-semibold text-slate-900">Permissions & Control</h2>
        <button
          type="button"
          data-skydive-id="permissions-close-btn"
          onClick={onClose}
          aria-label="Close permissions"
          className="p-1 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto skydive-scroll p-4 flex flex-col gap-5 text-xs">
        {/* Real macOS Desktop Bridge */}
        <section className="flex flex-col gap-2.5 pb-4 border-b border-slate-200/80">
          <div className="flex items-center gap-2 font-medium text-slate-900">
            <Laptop className="w-4 h-4 text-sky-600" />
            <span>Mac Desktop Bridge</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Run <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">npm run mac-agent</code> on your Mac to let Jarvis quit, minimize, maximize, click, and type inside real macOS apps.
          </p>

          {macConnected ? (
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-emerald-700">Connected to this Mac</span>
                <button
                  type="button"
                  onClick={onDisconnectMac}
                  className="text-slate-500 hover:text-rose-700 cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{macOpenApps.length} running apps visible</span>
                <button
                  type="button"
                  onClick={onRefreshMacApps}
                  className="text-sky-700 hover:text-sky-800 font-medium cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              {macOpenApps.length > 0 && (
                <p className="text-[11px] text-slate-600 leading-snug bg-slate-50 border border-slate-200/70 rounded-md px-2.5 py-1.5">
                  {macOpenApps.slice(0, 10).join(' · ')}
                </p>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onConnectMac(token);
              }}
              className="flex flex-col gap-2 pt-1"
            >
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste pairing token from Terminal"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md outline-none focus:border-sky-500 bg-white text-slate-900 font-mono"
              />
              <button
                type="submit"
                disabled={!token.trim()}
                className="w-full py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors cursor-pointer"
              >
                Connect Mac
              </button>
              {macError && <p className="text-[11px] text-rose-700 leading-snug">{macError}</p>}
            </form>
          )}
        </section>

        {/* Hardware access */}
        <section className="flex flex-col gap-2.5">
          <div className="font-medium text-slate-500">System Access</div>

          <div className="flex items-center justify-between py-2 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <Mic className="w-4 h-4 text-slate-600" />
              <div>
                <div className="font-medium text-slate-900">Microphone</div>
                <div className="text-[11px] text-slate-500 capitalize">{permissions.mic}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestVoice}
              className="px-2.5 py-1 text-[11px] font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-md cursor-pointer"
            >
              {permissions.mic === 'granted' ? 'Start' : 'Enable'}
            </button>
          </div>

          <label className="flex items-center justify-between py-2 border-b border-slate-100 cursor-pointer">
            <div className="pr-2">
              <div className="font-medium text-slate-900">Wake word (&ldquo;Hey Jarvis&rdquo;)</div>
              <div className="text-[11px] text-slate-500">
                {!wakeWordSupported
                  ? 'Not supported in this browser'
                  : wakeWordDenied
                  ? 'Microphone permission blocked'
                  : wakeWordActive
                  ? 'Listening hands-free for Hey Jarvis'
                  : permissions.wakeWordEnabled
                  ? 'Paused during live voice session'
                  : 'Off'}
              </div>
            </div>
            <input
              type="checkbox"
              data-skydive-id="toggle-wake-word"
              disabled={!wakeWordSupported}
              checked={permissions.wakeWordEnabled && wakeWordSupported}
              onChange={onToggleWakeWord}
              className="w-4 h-4 accent-sky-600 cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between py-2 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <MonitorUp className="w-4 h-4 text-slate-600" />
              <div>
                <div className="font-medium text-slate-900">Screen Capture</div>
                <div className="text-[11px] text-slate-500 capitalize">{permissions.screen}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestScreen}
              className="px-2.5 py-1 text-[11px] font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-md cursor-pointer"
            >
              {permissions.screen === 'active' ? 'Stop' : 'Share'}
            </button>
          </div>
        </section>

        {/* Human-in-the-loop safety */}
        <section className="flex flex-col gap-2.5">
          <div className="font-medium text-slate-500">Safety Overrides</div>

          <label className="flex items-center justify-between py-1.5 cursor-pointer">
            <div className="flex items-center gap-2.5 pr-2">
              <MousePointerClick className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="font-medium text-slate-900">Mouse Wins override</div>
                <div className="text-[11px] text-slate-500">Pause instantly when you move your cursor</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={permissions.mouseOverrideEnabled}
              onChange={onToggleMouseOverride}
              className="w-4 h-4 accent-sky-600 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between py-1.5 cursor-pointer">
            <div className="pr-2">
              <div className="font-medium text-slate-900">Auto-clear overlays</div>
              <div className="text-[11px] text-slate-500">Remove older circles on each new task</div>
            </div>
            <input
              type="checkbox"
              checked={permissions.autoClearAnnotations}
              onChange={onToggleAutoClear}
              className="w-4 h-4 accent-sky-600 cursor-pointer"
            />
          </label>
        </section>

        {/* Per-app control */}
        <section className="flex flex-col gap-1.5">
          <div className="font-medium text-slate-500 mb-1">App Control Permissions</div>
          {APPS.map((app) => (
            <label
              key={app}
              className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0 cursor-pointer"
            >
              <span className="font-medium text-slate-800">{APP_LABELS[app]}</span>
              <input
                type="checkbox"
                data-skydive-id={`perm-app-${app}`}
                checked={permissions.allowAppControl[app]}
                onChange={() => onToggleAppPermission(app)}
                className="w-4 h-4 accent-sky-600 cursor-pointer"
              />
            </label>
          ))}
        </section>
      </div>
    </aside>
  );
};
