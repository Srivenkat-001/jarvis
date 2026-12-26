import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AgentMode,
  AgentStatus,
  AnnotationItem,
  AppId,
  DesktopState,
  HistoryEntry,
  PermissionsState,
  SheetRow,
  SkydiveAction,
  SlideItem,
  TargetBoxInfo,
  VectorShape,
  WindowState,
} from './types/skydive';
import { APP_LABELS, INITIAL_DESKTOP_STATE, INITIAL_WINDOWS } from './data/initialDesktop';
import { Pcm24kPlayer, computeRms, float32ToBase64Pcm16, playWakeChime } from './lib/audio';
import { MacBridgeClient } from './lib/macBridge';
import { useWakeWord } from './hooks/useWakeWord';
import { TopBar } from './components/TopBar';
import { Dock } from './components/Dock';
import { DesktopWindow } from './components/DesktopWindow';
import { SheetsApp } from './components/apps/SheetsApp';
import { MailApp } from './components/apps/MailApp';
import { SlidesApp } from './components/apps/SlidesApp';
import { NotesApp } from './components/apps/NotesApp';
import { VectorApp } from './components/apps/VectorApp';
import { BrowserApp } from './components/apps/BrowserApp';
import { AnnotationOverlay } from './components/AnnotationOverlay';
import { AICursor } from './components/AICursor';
import { SkydiveBar } from './components/SkydiveBar';
import { PermissionsDrawer } from './components/PermissionsDrawer';
import { ActivityDrawer } from './components/ActivityDrawer';
import { ScreenShareStage } from './components/ScreenShareStage';

const WALLPAPER_URL = '/src/assets/images/skydive_desktop_wallpaper_1798266610387.jpg';
const ALL_APPS: AppId[] = ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'];

function collectLiveTargets(): TargetBoxInfo[] {
  const seen = new Set<string>();
  const out: TargetBoxInfo[] = [];
  document.querySelectorAll('[data-skydive-id]').forEach((el) => {
    const id = el.getAttribute('data-skydive-id');
    if (!id || seen.has(id)) return;
    seen.add(id);
    const label =
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      (el as HTMLElement).innerText?.trim().slice(0, 60) ||
      id;
    const prefix = id.split('-')[0] as AppId;
    const app: AppId | 'workspace' = ALL_APPS.includes(prefix) ? prefix : 'workspace';
    out.push({ id, label, app });
  });
  return out;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function actionApp(action: SkydiveAction): AppId | undefined {
  switch (action.type) {
    case 'focus_app':
    case 'close_app':
    case 'minimize_app':
    case 'maximize_app':
    case 'restore_app':
    case 'move_app':
    case 'resize_app':
    case 'toggle_app_permission':
      return action.app;
    case 'set_sheet_cell':
    case 'add_sheet_row':
    case 'delete_sheet_row':
    case 'sort_sheet':
    case 'rename_sheet':
      return 'sheets';
    case 'select_email':
    case 'switch_mail_folder':
    case 'draft_email':
    case 'discard_draft':
    case 'send_email':
    case 'delete_email':
      return 'mail';
    case 'select_slide':
    case 'update_slide':
    case 'add_slide':
    case 'delete_slide':
      return 'slides';
    case 'select_note':
    case 'update_note':
    case 'append_note':
    case 'add_note':
    case 'delete_note':
      return 'notes';
    case 'add_vector_shape':
    case 'update_vector_shape':
    case 'delete_vector_shape':
    case 'clear_vector_canvas':
      return 'vector';
    case 'navigate_browser':
    case 'add_browser_tab':
      return 'browser';
    default:
      return undefined;
  }
}

function targetForAction(action: SkydiveAction): string | undefined {
  switch (action.type) {
    case 'focus_app':
      return `dock-${action.app}`;
    case 'close_app':
      return `win-close-${action.app}`;
    case 'minimize_app':
      return `win-minimize-${action.app}`;
    case 'maximize_app':
    case 'restore_app':
      return `win-maximize-${action.app}`;
    case 'click_element':
    case 'set_input_value':
      return action.targetId;
    case 'set_sheet_cell':
      return `sheets-${action.rowId}-${action.field}`;
    case 'add_sheet_row':
      return 'sheets-add-row';
    case 'delete_sheet_row':
      return `sheets-${action.rowId}`;
    case 'switch_mail_folder':
      return `mail-folder-${action.folder}`;
    case 'draft_email':
      return 'mail-draft-body';
    case 'send_email':
      return 'mail-send-btn';
    case 'select_slide':
      return `slide-thumb-${action.slideId}`;
    case 'update_slide':
      return 'slides-active-canvas';
    case 'add_slide':
      return 'slides-add-btn';
    case 'select_note':
      return `note-item-${action.noteId}`;
    case 'update_note':
    case 'append_note':
      return 'notes-content-input';
    case 'add_vector_shape':
      return 'vector-canvas';
    case 'update_vector_shape':
    case 'delete_vector_shape':
      return `vector-${action.shapeId}`;
    case 'navigate_browser':
      return 'browser-tab-tab-1';
    case 'switch_mode':
      return `bar-mode-${action.mode}`;
    case 'toggle_drawer':
      return action.drawer === 'permissions'
        ? 'topbar-permissions'
        : action.drawer === 'activity'
        ? 'topbar-activity'
        : undefined;
    case 'toggle_app_permission':
      return `perm-app-${action.app}`;
    case 'annotate_circle':
    case 'annotate_box':
    case 'annotate_note':
      return action.targetId;
    case 'annotate_arrow':
      return action.toTargetId ?? action.targetId;
    default:
      return undefined;
  }
}

export default function App() {
  const [windows, setWindows] = useState<Record<AppId, WindowState>>(INITIAL_WINDOWS);
  const [activeApp, setActiveApp] = useState<AppId | null>('sheets');
  const [desktop, setDesktop] = useState<DesktopState>(INITIAL_DESKTOP_STATE);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [highlightedCell, setHighlightedCell] = useState<string | null>(null);

  const [mode, setMode] = useState<AgentMode>('act');
  const [status, setStatus] = useState<AgentStatus>('idle');
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wakePulse, setWakePulse] = useState(0);

  const [aiCursor, setAiCursor] = useState({ visible: false, x: 480, y: 280, clicking: false, label: '' });
  const [aiActiveApp, setAiActiveApp] = useState<AppId | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [permissions, setPermissions] = useState<PermissionsState>({
    mic: 'prompt',
    screen: 'idle',
    allowAppControl: {
      sheets: true,
      mail: true,
      slides: true,
      notes: true,
      vector: true,
      browser: true,
    },
    mouseOverrideEnabled: true,
    autoClearAnnotations: true,
    wakeWordEnabled: true,
  });

  // Live voice & screen share state
  const [voiceConnected, setVoiceConnected] = useState(false);
  const [voiceConnecting, setVoiceConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [macConnected, setMacConnected] = useState(false);
  const [macOpenApps, setMacOpenApps] = useState<string[]>([]);
  const [macError, setMacError] = useState<string | null>(null);

  // Refs to avoid stale closures inside async execution & WebSocket/audio callbacks
  const zCounterRef = useRef(20);
  const desktopRef = useRef(desktop);
  const windowsRef = useRef(windows);
  const modeRef = useRef(mode);
  const permissionsRef = useRef(permissions);
  const statusRef = useRef(status);
  const isMutedRef = useRef(isMuted);
  const historyRef = useRef(history);
  const screenFrameRef = useRef<string | null>(null);
  const macBridgeRef = useRef<MacBridgeClient | null>(null);
  const macConnectedRef = useRef(false);
  const macOpenAppsRef = useRef<string[]>([]);

  const actionQueueRef = useRef<SkydiveAction[]>([]);
  const executingRef = useRef(false);
  const pausedRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);
  const mouseTravelRef = useRef(0);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micProcRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<Pcm24kPlayer | null>(null);
  const levelRafRef = useRef<number | null>(null);

  useEffect(() => {
    const client = new MacBridgeClient((st) => {
      setMacConnected(st.connected);
      macConnectedRef.current = st.connected;
      if (st.apps) {
        setMacOpenApps(st.apps);
        macOpenAppsRef.current = st.apps;
      }
      setMacError(st.error || null);
    });
    macBridgeRef.current = client;
    return () => client.disconnect();
  }, []);

  useEffect(() => {
    desktopRef.current = desktop;
  }, [desktop]);
  useEffect(() => {
    windowsRef.current = windows;
  }, [windows]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    permissionsRef.current = permissions;
  }, [permissions]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const logEntry = useCallback(
    (summary: string, kind: HistoryEntry['kind'], app?: AppId, snapshot?: DesktopState) => {
      setHistory((prev) => [
        { id: uid('hist'), timestamp: nowTimeLabel(), summary, kind, app, snapshot },
        ...prev.slice(0, 79),
      ]);
    },
    []
  );

  // Full Window Management
  const focusApp = useCallback((id: AppId) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isOpen: true, isMinimized: false, zIndex: nextZ },
    }));
    setActiveApp(id);
  }, []);

  const closeApp = useCallback((id: AppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isOpen: false, isMinimized: false, isMaximized: false },
    }));
    setActiveApp((cur) => (cur === id ? null : cur));
  }, []);

  const minimizeApp = useCallback((id: AppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: true },
    }));
    setActiveApp((cur) => (cur === id ? null : cur));
  }, []);

  const maximizeApp = useCallback((id: AppId) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => {
      const w = prev[id];
      return {
        ...prev,
        [id]: {
          ...w,
          isOpen: true,
          isMinimized: false,
          isMaximized: true,
          prevBounds: w.isMaximized ? w.prevBounds : { x: w.x, y: w.y, width: w.width, height: w.height },
          zIndex: nextZ,
        },
      };
    });
    setActiveApp(id);
  }, []);

  const restoreApp = useCallback((id: AppId) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => {
      const w = prev[id];
      const b = w.prevBounds;
      return {
        ...prev,
        [id]: {
          ...w,
          isOpen: true,
          isMinimized: false,
          isMaximized: false,
          x: b?.x ?? w.x,
          y: b?.y ?? w.y,
          width: b?.width ?? w.width,
          height: b?.height ?? w.height,
          zIndex: nextZ,
        },
      };
    });
    setActiveApp(id);
  }, []);

  const toggleMaximizeApp = useCallback(
    (id: AppId) => {
      if (windowsRef.current[id].isMaximized) {
        restoreApp(id);
      } else {
        maximizeApp(id);
      }
    },
    [maximizeApp, restoreApp]
  );

  const moveApp = useCallback((id: AppId, x: number, y: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], x, y, isMaximized: false },
    }));
  }, []);

  const resizeApp = useCallback((id: AppId, width: number, height: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        width: Math.max(360, Math.min(window.innerWidth - 32, width)),
        height: Math.max(260, Math.min(window.innerHeight - 180, height)),
        isMaximized: false,
      },
    }));
  }, []);

  const tileWindows = useCallback((ids?: AppId[]) => {
    const targetIds =
      ids && ids.length > 0
        ? ids
        : ALL_APPS.filter((id) => windowsRef.current[id].isOpen && !windowsRef.current[id].isMinimized);
    if (targetIds.length === 0) return;

    const cols = targetIds.length === 1 ? 1 : targetIds.length <= 4 ? 2 : 3;
    const rows = Math.ceil(targetIds.length / cols);
    const pad = 16;
    const topOffset = 46;
    const bottomReserve = 196;
    const availW = window.innerWidth - pad * (cols + 1);
    const availH = Math.max(260, window.innerHeight - topOffset - bottomReserve - pad * (rows - 1));
    const cellW = Math.floor(availW / cols);
    const cellH = Math.floor(availH / rows);

    setWindows((prev) => {
      const next = { ...prev };
      targetIds.forEach((id, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        zCounterRef.current += 1;
        next[id] = {
          ...next[id],
          isOpen: true,
          isMinimized: false,
          isMaximized: false,
          x: pad + c * (cellW + pad),
          y: topOffset + r * (cellH + pad),
          width: cellW,
          height: cellH,
          zIndex: zCounterRef.current,
        };
      });
      return next;
    });
  }, []);

  const closeAllApps = useCallback(() => {
    setWindows((prev) => {
      const next = { ...prev };
      ALL_APPS.forEach((id) => {
        next[id] = { ...next[id], isOpen: false, isMinimized: false, isMaximized: false };
      });
      return next;
    });
    setActiveApp(null);
  }, []);

  const openAllApps = useCallback(() => {
    tileWindows(ALL_APPS);
    setActiveApp('sheets');
  }, [tileWindows]);

  // Undo last desktop mutation snapshot
  const undoCandidates = history.filter((h) => h.snapshot);
  const handleUndo = useCallback(() => {
    const idx = historyRef.current.findIndex((h) => h.snapshot);
    if (idx === -1) return;
    const entry = historyRef.current[idx];
    if (entry.snapshot) {
      setDesktop(entry.snapshot);
      setHistory((prev) => prev.filter((_, i) => i !== idx));
      setCaption(`Undid: ${entry.summary}`);
    }
  }, []);

  // Glide AI cursor cleanly toward a DOM target or fallback coordinate
  const moveCursorTo = useCallback(async (targetId?: string, normX?: number, normY?: number, label = '', click = false) => {
    let destX = window.innerWidth / 2;
    let destY = window.innerHeight / 2;
    if (targetId) {
      const el = document.querySelector(`[data-skydive-id="${CSS.escape(targetId)}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          destX = r.left + r.width / 2;
          destY = r.top + r.height / 2;
        }
      }
    } else if (typeof normX === 'number' && typeof normY === 'number') {
      destX = (normX / 1000) * window.innerWidth;
      destY = (normY / 1000) * window.innerHeight;
    }

    setAiCursor({ visible: true, x: destX, y: destY, clicking: false, label });
    await new Promise((r) => setTimeout(r, 320));
    if (click) {
      setAiCursor((prev) => ({ ...prev, clicking: true }));
      await new Promise((r) => setTimeout(r, 190));
      setAiCursor((prev) => ({ ...prev, clicking: false }));
    }
  }, []);

  // Execute a single action across ALL windows, apps, and DOM elements
  const executeSingleAction = useCallback(
    async (action: SkydiveAction): Promise<{ ok: boolean; note?: string }> => {
      const currentMode = modeRef.current;
      const app = actionApp(action);
      const isWindowCloseOrMin =
        action.type === 'close_app' ||
        action.type === 'minimize_app' ||
        action.type === 'close_all_apps';
      const isMutation =
        action.type !== 'focus_app' &&
        action.type !== 'restore_app' &&
        !action.type.startsWith('annotate_') &&
        action.type !== 'clear_annotations';

      if (isMutation && currentMode === 'guide') {
        logEntry(`Guide mode skipped action: ${action.summary}`, 'system', app);
        return { ok: false, note: 'Skipped mutation in Guide mode; use annotate_* tools to coach instead.' };
      }

      if (app && isMutation && action.type !== 'toggle_app_permission' && !permissionsRef.current.allowAppControl[app]) {
        logEntry(`Blocked by permission (${app}): ${action.summary}`, 'override', app);
        setCaption(`Permission for ${APP_LABELS[app]} is off. Enable it in Permissions or switch to Guide mode.`);
        return { ok: false, note: `User disabled control permissions for ${app}.` };
      }

      // Focus window before interacting inside it (except close/minimize/close_all)
      if (
        app &&
        !isWindowCloseOrMin &&
        action.type !== 'move_app' &&
        action.type !== 'resize_app' &&
        action.type !== 'maximize_app' &&
        action.type !== 'toggle_app_permission'
      ) {
        setAiActiveApp(app);
        focusApp(app);
        await new Promise((r) => setTimeout(r, 100));
      }

      const targetId = targetForAction(action);
      const shouldClick = isMutation && action.type !== 'navigate_browser' && action.type !== 'move_app' && action.type !== 'resize_app';
      if (action.type !== 'clear_annotations') {
        await moveCursorTo(
          targetId,
          'x' in action ? action.x : undefined,
          'y' in action ? action.y : undefined,
          action.summary,
          shouldClick
        );
      }

      const beforeSnapshot = structuredClone(desktopRef.current);

      switch (action.type) {
        // Window Management
        case 'focus_app':
          focusApp(action.app);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'close_app':
          closeApp(action.app);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'minimize_app':
          minimizeApp(action.app);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'maximize_app':
          maximizeApp(action.app);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'restore_app':
          restoreApp(action.app);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'move_app':
          moveApp(action.app, action.x, action.y);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'resize_app':
          resizeApp(action.app, action.width, action.height);
          logEntry(action.summary, 'action', action.app);
          return { ok: true };
        case 'tile_windows':
          tileWindows();
          logEntry(action.summary, 'action');
          return { ok: true };
        case 'close_all_apps':
          closeAllApps();
          logEntry(action.summary, 'action');
          return { ok: true };
        case 'open_all_apps':
          openAllApps();
          logEntry(action.summary, 'action');
          return { ok: true };

        // Generic direct DOM element control
        case 'click_element': {
          const el = document.querySelector(`[data-skydive-id="${CSS.escape(action.targetId)}"]`) as HTMLElement | null;
          if (!el) return { ok: false, note: `Element "${action.targetId}" not found or currently hidden.` };
          el.click();
          logEntry(action.summary, 'action');
          return { ok: true };
        }
        case 'set_input_value': {
          const el = document.querySelector(`[data-skydive-id="${CSS.escape(action.targetId)}"]`) as
            | HTMLInputElement
            | HTMLTextAreaElement
            | null;
          if (!el) return { ok: false, note: `Input "${action.targetId}" not found.` };
          el.focus();
          const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          nativeSetter?.call(el, action.value);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          logEntry(action.summary, 'action');
          return { ok: true };
        }

        // Sheets CRUD
        case 'set_sheet_cell':
          setHighlightedCell(`sheets-${action.rowId}-${action.field}`);
          setDesktop((prev) => ({
            ...prev,
            sheetRows: prev.sheetRows.map((row) =>
              row.id === action.rowId
                ? { ...row, [action.field]: action.field === 'amount' ? Number(action.value) : action.value }
                : row
            ),
          }));
          logEntry(action.summary, 'action', 'sheets', beforeSnapshot);
          window.setTimeout(() => setHighlightedCell(null), 1600);
          return { ok: true };
        case 'add_sheet_row':
          setDesktop((prev) => ({
            ...prev,
            sheetRows: [...prev.sheetRows, { ...action.row, id: uid('row') }],
          }));
          logEntry(action.summary, 'action', 'sheets', beforeSnapshot);
          return { ok: true };
        case 'delete_sheet_row':
          setDesktop((prev) => ({
            ...prev,
            sheetRows: prev.sheetRows.filter((r) => r.id !== action.rowId),
          }));
          logEntry(action.summary, 'action', 'sheets', beforeSnapshot);
          return { ok: true };
        case 'sort_sheet': {
          const dir = action.direction === 'desc' ? -1 : 1;
          setDesktop((prev) => ({
            ...prev,
            sheetRows: [...prev.sheetRows].sort((a, b) => {
              const av = a[action.field];
              const bv = b[action.field];
              if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
              return String(av).localeCompare(String(bv)) * dir;
            }),
          }));
          logEntry(action.summary, 'action', 'sheets', beforeSnapshot);
          return { ok: true };
        }
        case 'rename_sheet':
          setDesktop((prev) => ({ ...prev, sheetTitle: action.title }));
          logEntry(action.summary, 'action', 'sheets', beforeSnapshot);
          return { ok: true };

        // Mail CRUD
        case 'select_email':
          setDesktop((prev) => ({
            ...prev,
            composeOpen: false,
            activeEmailId: action.emailId,
            emails: prev.emails.map((e) => (e.id === action.emailId ? { ...e, unread: false } : e)),
          }));
          logEntry(action.summary, 'action', 'mail');
          return { ok: true };
        case 'switch_mail_folder':
          setDesktop((prev) => ({ ...prev, mailFolder: action.folder, composeOpen: false }));
          logEntry(action.summary, 'action', 'mail');
          return { ok: true };
        case 'draft_email':
          setDesktop((prev) => ({
            ...prev,
            composeOpen: true,
            composeDraft: { to: action.to, subject: action.subject, body: action.body },
          }));
          logEntry(action.summary, 'action', 'mail', beforeSnapshot);
          return { ok: true };
        case 'discard_draft':
          setDesktop((prev) => ({
            ...prev,
            composeOpen: false,
            composeDraft: { to: '', subject: '', body: '' },
          }));
          logEntry(action.summary, 'action', 'mail', beforeSnapshot);
          return { ok: true };
        case 'send_email':
          setDesktop((prev) => {
            if (!prev.composeDraft.to.trim()) return prev;
            const sent = {
              id: uid('mail'),
              from: 'you@company.com',
              to: prev.composeDraft.to,
              subject: prev.composeDraft.subject || '(No subject)',
              body: prev.composeDraft.body,
              date: 'Just now',
              unread: false,
              folder: 'sent' as const,
            };
            return {
              ...prev,
              emails: [sent, ...prev.emails],
              activeEmailId: sent.id,
              mailFolder: 'sent',
              composeOpen: false,
              composeDraft: { to: '', subject: '', body: '' },
            };
          });
          logEntry(action.summary, 'action', 'mail', beforeSnapshot);
          return { ok: true };
        case 'delete_email':
          setDesktop((prev) => ({
            ...prev,
            emails: prev.emails.filter((e) => e.id !== action.emailId),
          }));
          logEntry(action.summary, 'action', 'mail', beforeSnapshot);
          return { ok: true };

        // Slides CRUD
        case 'select_slide':
          setDesktop((prev) => ({ ...prev, activeSlideId: action.slideId }));
          logEntry(action.summary, 'action', 'slides');
          return { ok: true };
        case 'update_slide':
          setDesktop((prev) => ({
            ...prev,
            activeSlideId: action.slideId || prev.activeSlideId,
            slides: prev.slides.map((s) =>
              s.id === action.slideId
                ? {
                    ...s,
                    title: action.title ?? s.title,
                    subtitle: action.subtitle ?? s.subtitle,
                    bullets: action.bullets ?? s.bullets,
                    accent: action.accent ?? s.accent,
                  }
                : s
            ),
          }));
          logEntry(action.summary, 'action', 'slides', beforeSnapshot);
          return { ok: true };
        case 'add_slide': {
          const newSlide: SlideItem = {
            id: uid('slide'),
            title: action.title,
            subtitle: action.subtitle || 'Updated by Jarvis',
            bullets: action.bullets,
            accent: action.accent || 'sky',
          };
          setDesktop((prev) => ({
            ...prev,
            slides: [...prev.slides, newSlide],
            activeSlideId: newSlide.id,
          }));
          logEntry(action.summary, 'action', 'slides', beforeSnapshot);
          return { ok: true };
        }
        case 'delete_slide':
          setDesktop((prev) => {
            if (prev.slides.length <= 1) return prev;
            const remaining = prev.slides.filter((s) => s.id !== action.slideId);
            return {
              ...prev,
              slides: remaining,
              activeSlideId: remaining[0]?.id || '',
            };
          });
          logEntry(action.summary, 'action', 'slides', beforeSnapshot);
          return { ok: true };

        // Notes CRUD
        case 'select_note':
          setDesktop((prev) => ({ ...prev, activeNoteId: action.noteId }));
          logEntry(action.summary, 'action', 'notes');
          return { ok: true };
        case 'update_note':
          setDesktop((prev) => ({
            ...prev,
            activeNoteId: action.noteId || prev.activeNoteId,
            notes: prev.notes.map((n) =>
              n.id === action.noteId
                ? { ...n, title: action.title ?? n.title, content: action.content, updatedAt: 'Just now' }
                : n
            ),
          }));
          logEntry(action.summary, 'action', 'notes', beforeSnapshot);
          return { ok: true };
        case 'append_note':
          setDesktop((prev) => ({
            ...prev,
            activeNoteId: action.noteId || prev.activeNoteId,
            notes: prev.notes.map((n) =>
              n.id === action.noteId
                ? { ...n, content: `${n.content}\n${action.text}`, updatedAt: 'Just now' }
                : n
            ),
          }));
          logEntry(action.summary, 'action', 'notes', beforeSnapshot);
          return { ok: true };
        case 'add_note': {
          const note = { id: uid('note'), title: action.title, content: action.content, updatedAt: 'Just now' };
          setDesktop((prev) => ({ ...prev, notes: [note, ...prev.notes], activeNoteId: note.id }));
          logEntry(action.summary, 'action', 'notes', beforeSnapshot);
          return { ok: true };
        }
        case 'delete_note':
          setDesktop((prev) => {
            if (prev.notes.length <= 1) return prev;
            const remaining = prev.notes.filter((n) => n.id !== action.noteId);
            return { ...prev, notes: remaining, activeNoteId: remaining[0]?.id || '' };
          });
          logEntry(action.summary, 'action', 'notes', beforeSnapshot);
          return { ok: true };

        // Vector CRUD
        case 'add_vector_shape': {
          const nextShape: VectorShape = { ...action.shape, id: uid('shape') };
          setDesktop((prev) => ({ ...prev, vectorShapes: [...prev.vectorShapes, nextShape] }));
          logEntry(action.summary, 'action', 'vector', beforeSnapshot);
          return { ok: true };
        }
        case 'update_vector_shape':
          setDesktop((prev) => ({
            ...prev,
            vectorShapes: prev.vectorShapes.map((sh) =>
              sh.id === action.shapeId
                ? {
                    ...sh,
                    label: action.label ?? sh.label,
                    fill: action.fill ?? sh.fill,
                    textColor: action.textColor ?? sh.textColor,
                    x: action.x ?? sh.x,
                    y: action.y ?? sh.y,
                    width: action.width ?? sh.width,
                    height: action.height ?? sh.height,
                  }
                : sh
            ),
          }));
          logEntry(action.summary, 'action', 'vector', beforeSnapshot);
          return { ok: true };
        case 'delete_vector_shape':
          setDesktop((prev) => ({
            ...prev,
            vectorShapes: prev.vectorShapes.filter((sh) => sh.id !== action.shapeId),
          }));
          logEntry(action.summary, 'action', 'vector', beforeSnapshot);
          return { ok: true };
        case 'clear_vector_canvas':
          setDesktop((prev) => ({ ...prev, vectorShapes: [] }));
          logEntry(action.summary, 'action', 'vector', beforeSnapshot);
          return { ok: true };

        // Browser
        case 'navigate_browser':
          setDesktop((prev) => ({ ...prev, activeBrowserUrl: action.url }));
          logEntry(action.summary, 'action', 'browser', beforeSnapshot);
          return { ok: true };
        case 'add_browser_tab':
          setDesktop((prev) => ({
            ...prev,
            browserTabs: [...prev.browserTabs, { id: uid('tab'), title: action.title, url: action.url }],
            activeBrowserUrl: action.url,
          }));
          logEntry(action.summary, 'action', 'browser', beforeSnapshot);
          return { ok: true };

        // System Controls
        case 'switch_mode':
          setMode(action.mode);
          logEntry(action.summary, 'system');
          return { ok: true };
        case 'toggle_drawer':
          setPermissionsOpen(action.drawer === 'permissions');
          setHistoryOpen(action.drawer === 'activity');
          logEntry(action.summary, 'system');
          return { ok: true };
        case 'toggle_app_permission':
          setPermissions((p) => ({
            ...p,
            allowAppControl: { ...p.allowAppControl, [action.app]: action.enabled },
          }));
          logEntry(action.summary, 'system', action.app);
          return { ok: true };
        case 'undo_last':
          handleUndo();
          return { ok: true };

        // Visual Overlays
        case 'annotate_circle':
          setAnnotations((prev) => [
            ...prev,
            {
              id: uid('ann'),
              kind: 'circle',
              targetId: action.targetId,
              x: action.x,
              y: action.y,
              label: action.label,
              color: action.color || '#0284c7',
              createdAt: Date.now(),
            },
          ]);
          logEntry(action.summary, 'annotation', app);
          return { ok: true };
        case 'annotate_arrow':
          setAnnotations((prev) => [
            ...prev,
            {
              id: uid('ann'),
              kind: 'arrow',
              targetId: action.targetId,
              toTargetId: action.toTargetId,
              x: action.x,
              y: action.y,
              toX: action.toX,
              toY: action.toY,
              label: action.label,
              color: action.color || '#0284c7',
              createdAt: Date.now(),
            },
          ]);
          logEntry(action.summary, 'annotation', app);
          return { ok: true };
        case 'annotate_box':
          setAnnotations((prev) => [
            ...prev,
            {
              id: uid('ann'),
              kind: 'box',
              targetId: action.targetId,
              x: action.x,
              y: action.y,
              width: action.width,
              height: action.height,
              label: action.label,
              color: action.color || '#0284c7',
              createdAt: Date.now(),
            },
          ]);
          logEntry(action.summary, 'annotation', app);
          return { ok: true };
        case 'annotate_note':
          setAnnotations((prev) => [
            ...prev,
            {
              id: uid('ann'),
              kind: 'note',
              targetId: action.targetId,
              x: action.x,
              y: action.y,
              label: action.label,
              color: action.color || '#0284c7',
              createdAt: Date.now(),
            },
          ]);
          logEntry(action.summary, 'annotation', app);
          return { ok: true };
        case 'clear_annotations':
          setAnnotations([]);
          logEntry(action.summary, 'annotation');
          return { ok: true };

        // Real macOS Companion Agent execution
        case 'mac_list_apps':
        case 'mac_open_app':
        case 'mac_close_app':
        case 'mac_minimize_app':
        case 'mac_maximize_app':
        case 'mac_move_window':
        case 'mac_type_text':
        case 'mac_press_hotkey':
        case 'mac_click':
        case 'mac_scroll':
        case 'mac_screenshot':
        case 'mac_open_url': {
          const bridge = macBridgeRef.current;
          if (!bridge || !bridge.isConnected()) {
            const msg = 'Connect the Mac Desktop Bridge in Permissions to control real macOS apps.';
            setCaption(msg);
            logEntry(msg, 'override');
            return { ok: false, note: msg };
          }
          const res = await bridge.sendCommand(action as unknown as Record<string, unknown>);
          if (res.apps) {
            setMacOpenApps(res.apps);
            macOpenAppsRef.current = res.apps;
          }
          if (res.base64Jpeg) {
            screenFrameRef.current = res.base64Jpeg;
          }
          if (!res.ok) {
            setError(res.error || 'Mac command failed.');
            logEntry(`Mac error: ${res.error || action.summary}`, 'override');
            return { ok: false, note: res.error };
          }
          logEntry(res.message || action.summary, 'action');
          if (action.type === 'mac_close_app' || action.type === 'mac_open_app') {
            void bridge.sendCommand({ type: 'mac_list_apps' }).then((r) => {
              if (r.apps) {
                setMacOpenApps(r.apps);
                macOpenAppsRef.current = r.apps;
              }
            });
          }
          return { ok: true, note: res.message || (res.apps ? res.apps.join(', ') : 'Done') };
        }
      }
    },
    [closeAllApps, closeApp, focusApp, handleUndo, logEntry, maximizeApp, minimizeApp, moveApp, moveCursorTo, openAllApps, resizeApp, restoreApp, tileWindows]
  );

  // Drain queued actions smoothly with pause/override support
  const drainQueue = useCallback(async () => {
    if (executingRef.current) return;
    executingRef.current = true;
    setStatus(modeRef.current === 'guide' ? 'guiding' : 'acting');

    while (actionQueueRef.current.length > 0 && !pausedRef.current) {
      const next = actionQueueRef.current.shift()!;
      await executeSingleAction(next);
      await new Promise((r) => setTimeout(r, 170));
    }

    executingRef.current = false;
    setAiActiveApp(null);
    if (!pausedRef.current) {
      setAiCursor((prev) => ({ ...prev, label: '' }));
      setStatus(voiceConnected ? 'listening' : 'idle');
      window.setTimeout(() => {
        if (!executingRef.current) {
          setAiCursor((prev) => ({ ...prev, visible: false }));
        }
      }, 1200);
    }
  }, [executeSingleAction, voiceConnected]);

  const stopImmediately = useCallback(
    (reason = 'Stopped — you have control.') => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      actionQueueRef.current = [];
      pausedRef.current = false;
      playerRef.current?.stopAll();
      setAiActiveApp(null);
      setAiCursor((prev) => ({ ...prev, visible: false, clicking: false, label: '' }));
      setStatus(voiceConnected ? 'listening' : 'idle');
      setCaption(reason);
      logEntry(reason, 'override');
    },
    [logEntry, voiceConnected]
  );

  const pauseByOverride = useCallback(() => {
    if (pausedRef.current) return;
    pausedRef.current = true;
    playerRef.current?.stopAll();
    setStatus('paused');
    setCaption('Paused because you moved the mouse — click Resume or steer Jarvis.');
    logEntry('Mouse Wins override paused cursor', 'override');
  }, [logEntry]);

  const resumeQueue = useCallback(() => {
    pausedRef.current = false;
    mouseTravelRef.current = 0;
    lastMousePosRef.current = null;
    if (actionQueueRef.current.length > 0) {
      setCaption('Resuming remaining steps…');
      void drainQueue();
    } else {
      setStatus(voiceConnected ? 'listening' : 'idle');
      setCaption('Ready.');
    }
  }, [drainQueue, voiceConnected]);

  // "Mouse Wins" manual override + Escape hotkey
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!permissionsRef.current.mouseOverrideEnabled) return;
      if (statusRef.current !== 'acting') {
        lastMousePosRef.current = null;
        mouseTravelRef.current = 0;
        return;
      }
      if (lastMousePosRef.current) {
        const dist = Math.hypot(e.clientX - lastMousePosRef.current.x, e.clientY - lastMousePosRef.current.y);
        mouseTravelRef.current += dist;
        if (mouseTravelRef.current > 46) {
          mouseTravelRef.current = 0;
          pauseByOverride();
        }
      }
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        (statusRef.current === 'acting' ||
          statusRef.current === 'guiding' ||
          statusRef.current === 'thinking' ||
          statusRef.current === 'paused')
      ) {
        stopImmediately('Stopped via Escape — you have control.');
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pauseByOverride, stopImmediately]);

  // Submit text/voice command with live DOM target discovery
  const handleSubmitPrompt = useCallback(
    async (text: string) => {
      abortControllerRef.current?.abort();
      actionQueueRef.current = [];
      pausedRef.current = false;
      playerRef.current?.stopAll();

      if (permissionsRef.current.autoClearAnnotations) {
        setAnnotations([]);
      }

      setError(null);
      setCaption(text);
      logEntry(`"${text}"`, 'voice');

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'text',
            text: `[Mode: ${modeRef.current.toUpperCase()}] User request: ${text}\nCurrent desktop state: ${JSON.stringify(
              desktopRef.current
            )}\nOpen windows: ${JSON.stringify(windowsRef.current)}\nLive DOM targets: ${JSON.stringify(
              collectLiveTargets()
            )}`,
          })
        );
        setStatus('listening');
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStatus('thinking');

      try {
        const res = await fetch('/api/skydive/act', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: text,
            mode: modeRef.current,
            macConnected: macConnectedRef.current,
            macOpenApps: macOpenAppsRef.current,
            desktopState: { ...desktopRef.current, windows: windowsRef.current },
            targets: collectLiveTargets(),
            permissions: permissionsRef.current.allowAppControl,
            history: historyRef.current.slice(0, 6).map((h) => h.summary),
            screenFrameBase64: screenFrameRef.current || undefined,
          }),
        });

        const data = (await res.json()) as { reply?: string; actions?: SkydiveAction[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }

        if (data.reply) {
          setCaption(data.reply);
        }

        if (Array.isArray(data.actions) && data.actions.length > 0) {
          actionQueueRef.current = [...data.actions];
          void drainQueue();
        } else {
          setStatus('idle');
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Unable to reach Jarvis.';
        setError(msg);
        setStatus('idle');
      }
    },
    [drainQueue, logEntry, screenStream]
  );

  // Live Voice cleanup
  const disconnectVoice = useCallback(async () => {
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    micProcRef.current?.disconnect();
    micProcRef.current = null;
    if (micCtxRef.current) {
      await micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (playerRef.current) {
      await playerRef.current.close();
      playerRef.current = null;
    }

    setVoiceConnected(false);
    setVoiceConnecting(false);
    setIsMuted(false);
    setAudioLevel(0);
    setStatus('idle');
  }, []);

  // Connect real-time Gemini Live Voice WebSocket
  const connectVoice = useCallback(async () => {
    if (voiceConnected || voiceConnecting) {
      await disconnectVoice();
      setCaption('Live voice ended.');
      return;
    }

    setError(null);
    setVoiceConnecting(true);
    setCaption('Connecting live voice…');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setPermissions((p) => ({ ...p, mic: 'granted' }));

      const player = new Pcm24kPlayer();
      player.ensureContext();
      playerRef.current = player;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      let micLevel = 0;

      const animateLevel = () => {
        const outLevel = playerRef.current?.getLevel() ?? 0;
        setAudioLevel(Math.max(micLevel, outLevel));
        levelRafRef.current = requestAnimationFrame(animateLevel);
      };
      levelRafRef.current = requestAnimationFrame(animateLevel);

      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data) as {
          type: string;
          data?: string;
          text?: string;
          message?: string;
          id?: string;
          name?: string;
          action?: SkydiveAction;
        };

        if (msg.type === 'ready') {
          setVoiceConnecting(false);
          setVoiceConnected(true);
          setStatus('listening');
          setCaption('Listening — speak naturally or interrupt anytime.');
          logEntry('Live voice session started', 'voice');

          ws.send(
            JSON.stringify({
              type: 'text',
              text: `Workspace snapshot (mode: ${modeRef.current}): ${JSON.stringify(
                desktopRef.current
              )}\nOpen windows: ${JSON.stringify(windowsRef.current)}\nLive DOM targets: ${JSON.stringify(
                collectLiveTargets()
              )}`,
            })
          );
        } else if (msg.type === 'audio' && msg.data) {
          player.enqueueBase64Pcm(msg.data);
        } else if (msg.type === 'interrupted') {
          player.stopAll();
          actionQueueRef.current = [];
          setStatus('listening');
        } else if (msg.type === 'input_transcript' && msg.text) {
          setCaption(`You: ${msg.text}`);
        } else if (msg.type === 'output_transcript' && msg.text) {
          setCaption(msg.text);
        } else if (msg.type === 'tool_call' && msg.action && msg.id && msg.name) {
          const result = await executeSingleAction(msg.action);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'tool_result',
                id: msg.id,
                name: msg.name,
                result: { ...result, mode: modeRef.current },
              })
            );
          }
        } else if (msg.type === 'error') {
          setError(msg.message || 'Live voice error.');
          await disconnectVoice();
        } else if (msg.type === 'closed') {
          await disconnectVoice();
        }
      };

      ws.onerror = () => {
        setError('Unable to connect to the live voice service.');
        void disconnectVoice();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          void disconnectVoice();
        }
      };

      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const micCtx = new AudioCtx({ sampleRate: 16000 });
      micCtxRef.current = micCtx;
      const source = micCtx.createMediaStreamSource(stream);
      const processor = micCtx.createScriptProcessor(4096, 1, 1);
      micProcRef.current = processor;

      source.connect(processor);
      processor.connect(micCtx.destination);

      processor.onaudioprocess = (e) => {
        const channel = e.inputBuffer.getChannelData(0);
        if (isMutedRef.current) {
          micLevel = 0;
          return;
        }
        micLevel = computeRms(channel);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'audio',
              audio: float32ToBase64Pcm16(channel),
            })
          );
        }
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      setPermissions((p) => ({ ...p, mic: 'denied' }));
      setError(msg);
      await disconnectVoice();
    }
  }, [disconnectVoice, executeSingleAction, logEntry, voiceConnected, voiceConnecting]);

  // "Hey Jarvis" hands-free wake word listener
  const handleWake = useCallback(
    (trailingCommand?: string) => {
      playWakeChime();
      setWakePulse((n) => n + 1);
      logEntry(trailingCommand ? `Woke on "Hey Jarvis": ${trailingCommand}` : 'Woke on "Hey Jarvis"', 'voice');

      if (trailingCommand && trailingCommand.length > 1) {
        void handleSubmitPrompt(trailingCommand);
      } else {
        setCaption('Yes? Listening — speak or type your command.');
        if (!voiceConnected && !voiceConnecting) {
          void connectVoice();
        }
      }
    },
    [connectVoice, handleSubmitPrompt, logEntry, voiceConnected, voiceConnecting]
  );

  const wakeWord = useWakeWord({
    enabled: permissions.wakeWordEnabled,
    paused: voiceConnected || voiceConnecting,
    onWake: handleWake,
  });

  // Real Screen Share toggle (getDisplayMedia)
  const toggleScreenShare = useCallback(async () => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
      screenFrameRef.current = null;
      setPermissions((p) => ({ ...p, screen: 'idle' }));
      setAnnotations([]);
      logEntry('Screen share stopped', 'system');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenStream(null);
        screenFrameRef.current = null;
        setPermissions((p) => ({ ...p, screen: 'idle' }));
      });
      setScreenStream(stream);
      setPermissions((p) => ({ ...p, screen: 'active' }));
      setAnnotations([]);
      setCaption('Sharing live screen — ask Jarvis to explain, highlight, or guide you.');
      logEntry('Screen share started', 'system');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Screen capture permission denied.';
      setPermissions((p) => ({ ...p, screen: 'denied' }));
      setError(msg);
    }
  }, [logEntry, screenStream]);

  const handleCapturedFrame = useCallback((base64Jpeg: string) => {
    screenFrameRef.current = base64Jpeg;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'video', video: base64Jpeg }));
    }
  }, []);

  const handleModeChange = useCallback(
    (next: AgentMode) => {
      setMode(next);
      logEntry(`Switched to ${next === 'act' ? 'Act' : 'Guide'} mode`, 'system');
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'text', text: `[Mode switched to ${next.toUpperCase()}]` }));
      }
    },
    [logEntry]
  );

  // Direct user handlers
  const handleUpdateSheetCell = (rowId: string, field: keyof Omit<SheetRow, 'id'>, value: string | number) => {
    setDesktop((prev) => ({
      ...prev,
      sheetRows: prev.sheetRows.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)),
    }));
  };

  const handleAddSheetRow = () => {
    const nextNum = 2055 + desktop.sheetRows.length;
    setDesktop((prev) => ({
      ...prev,
      sheetRows: [
        ...prev.sheetRows,
        {
          id: uid('row'),
          client: 'New Account',
          email: 'ap@newaccount.com',
          invoice: `INV-${nextNum}`,
          amount: 4500,
          dueDate: '2027-01-20',
          status: 'Pending',
          notes: 'Added manually',
        },
      ],
    }));
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-gradient-to-b from-[#b9ccef] via-[#dce5f2] to-[#c7dff2]">
      <img
        src={WALLPAPER_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover pointer-events-none select-none"
      />

      <TopBar
        activeApp={activeApp}
        screenSharing={Boolean(screenStream)}
        macConnected={macConnected}
        annotationCount={annotations.length}
        onToggleScreenShare={toggleScreenShare}
        onClearAnnotations={() => setAnnotations([])}
        onOpenHistory={() => {
          setPermissionsOpen(false);
          setHistoryOpen((v) => !v);
        }}
        onOpenPermissions={() => {
          setHistoryOpen(false);
          setPermissionsOpen((v) => !v);
        }}
      />

      <ScreenShareStage stream={screenStream} onCaptureFrame={handleCapturedFrame} />

      {!screenStream && (
        <div className="relative w-full h-full pt-9">
          <DesktopWindow
            win={windows.sheets}
            isActive={activeApp === 'sheets'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <SheetsApp
              title={desktop.sheetTitle}
              rows={desktop.sheetRows}
              highlightedCell={highlightedCell}
              onUpdateCell={handleUpdateSheetCell}
              onAddRow={handleAddSheetRow}
            />
          </DesktopWindow>

          <DesktopWindow
            win={windows.mail}
            isActive={activeApp === 'mail'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <MailApp
              emails={desktop.emails}
              activeEmailId={desktop.activeEmailId}
              folder={desktop.mailFolder}
              composeOpen={desktop.composeOpen}
              composeDraft={desktop.composeDraft}
              onFolderChange={(folder) => setDesktop((p) => ({ ...p, mailFolder: folder }))}
              onSelectEmail={(id) => setDesktop((p) => ({ ...p, activeEmailId: id }))}
              onToggleCompose={(open) => setDesktop((p) => ({ ...p, composeOpen: open }))}
              onUpdateDraft={(patch) =>
                setDesktop((p) => ({ ...p, composeDraft: { ...p.composeDraft, ...patch } }))
              }
              onSendDraft={() => {
                if (!desktop.composeDraft.to.trim()) return;
                const snap = structuredClone(desktop);
                const sent = {
                  id: uid('mail'),
                  from: 'you@company.com',
                  to: desktop.composeDraft.to,
                  subject: desktop.composeDraft.subject || '(No subject)',
                  body: desktop.composeDraft.body,
                  date: 'Just now',
                  unread: false,
                  folder: 'sent' as const,
                };
                setDesktop((p) => ({
                  ...p,
                  emails: [sent, ...p.emails],
                  activeEmailId: sent.id,
                  mailFolder: 'sent',
                  composeOpen: false,
                  composeDraft: { to: '', subject: '', body: '' },
                }));
                logEntry(`Sent email to ${sent.to}`, 'action', 'mail', snap);
              }}
            />
          </DesktopWindow>

          <DesktopWindow
            win={windows.slides}
            isActive={activeApp === 'slides'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <SlidesApp
              slides={desktop.slides}
              activeSlideId={desktop.activeSlideId}
              onSelectSlide={(id) => setDesktop((p) => ({ ...p, activeSlideId: id }))}
              onUpdateSlide={(slideId, patch) =>
                setDesktop((p) => ({
                  ...p,
                  slides: p.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
                }))
              }
              onAddSlide={() => {
                const next: SlideItem = {
                  id: uid('slide'),
                  title: `Slide ${desktop.slides.length + 1}`,
                  subtitle: 'Key highlights',
                  bullets: ['Add your first takeaway here'],
                  accent: 'sky',
                };
                setDesktop((p) => ({ ...p, slides: [...p.slides, next], activeSlideId: next.id }));
              }}
            />
          </DesktopWindow>

          <DesktopWindow
            win={windows.notes}
            isActive={activeApp === 'notes'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <NotesApp
              notes={desktop.notes}
              activeNoteId={desktop.activeNoteId}
              onSelectNote={(id) => setDesktop((p) => ({ ...p, activeNoteId: id }))}
              onUpdateNote={(id, patch) =>
                setDesktop((p) => ({
                  ...p,
                  notes: p.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
                }))
              }
              onAddNote={() => {
                const next = { id: uid('note'), title: 'Untitled Note', updatedAt: 'Just now', content: '' };
                setDesktop((p) => ({ ...p, notes: [next, ...p.notes], activeNoteId: next.id }));
              }}
            />
          </DesktopWindow>

          <DesktopWindow
            win={windows.vector}
            isActive={activeApp === 'vector'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <VectorApp
              shapes={desktop.vectorShapes}
              onAddShape={(kind) => {
                const shape: VectorShape = {
                  id: uid('shape'),
                  kind,
                  label: kind === 'text' ? 'Headline' : kind === 'circle' ? 'NEW' : 'Block',
                  x: 80 + desktop.vectorShapes.length * 14,
                  y: 60 + desktop.vectorShapes.length * 10,
                  width: kind === 'circle' ? 68 : kind === 'text' ? 200 : 140,
                  height: kind === 'circle' ? 68 : 48,
                  fill: kind === 'text' ? 'transparent' : '#0284c7',
                  textColor: kind === 'text' ? '#0f172a' : '#ffffff',
                };
                setDesktop((p) => ({ ...p, vectorShapes: [...p.vectorShapes, shape] }));
              }}
              onUpdateShape={(id, patch) =>
                setDesktop((p) => ({
                  ...p,
                  vectorShapes: p.vectorShapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                }))
              }
              onDeleteShape={(id) =>
                setDesktop((p) => ({
                  ...p,
                  vectorShapes: p.vectorShapes.filter((s) => s.id !== id),
                }))
              }
            />
          </DesktopWindow>

          <DesktopWindow
            win={windows.browser}
            isActive={activeApp === 'browser'}
            onFocus={focusApp}
            onClose={closeApp}
            onMinimize={minimizeApp}
            onToggleMaximize={toggleMaximizeApp}
            onMove={moveApp}
            aiActiveApp={aiActiveApp}
          >
            <BrowserApp
              tabs={desktop.browserTabs}
              activeUrl={desktop.activeBrowserUrl}
              sheetRows={desktop.sheetRows}
              onNavigate={(url) => setDesktop((p) => ({ ...p, activeBrowserUrl: url }))}
            />
          </DesktopWindow>
        </div>
      )}

      <AnnotationOverlay
        annotations={annotations}
        onDismiss={(id) => setAnnotations((prev) => prev.filter((a) => a.id !== id))}
      />

      <AICursor
        visible={aiCursor.visible}
        x={aiCursor.x}
        y={aiCursor.y}
        clicking={aiCursor.clicking}
        label={aiCursor.label}
      />

      <SkydiveBar
        mode={mode}
        status={status}
        voiceConnected={voiceConnected}
        voiceConnecting={voiceConnecting}
        isMuted={isMuted}
        audioLevel={audioLevel}
        wakeWordEnabled={permissions.wakeWordEnabled}
        wakeWordActive={wakeWord.active}
        wakePulse={wakePulse}
        caption={caption}
        error={error}
        onModeChange={handleModeChange}
        onSubmitPrompt={handleSubmitPrompt}
        onToggleVoice={connectVoice}
        onToggleMute={() => setIsMuted((m) => !m)}
        onToggleWakeWord={() =>
          setPermissions((p) => ({ ...p, wakeWordEnabled: !p.wakeWordEnabled }))
        }
        onStop={() => stopImmediately()}
        onResume={resumeQueue}
        onClearError={() => setError(null)}
      />

      <Dock windows={windows} activeApp={activeApp} onOpenApp={focusApp} />

      <PermissionsDrawer
        open={permissionsOpen}
        permissions={permissions}
        wakeWordSupported={wakeWord.supported}
        wakeWordActive={wakeWord.active}
        wakeWordDenied={wakeWord.denied}
        macConnected={macConnected}
        macOpenApps={macOpenApps}
        macError={macError}
        onConnectMac={(token) => macBridgeRef.current?.connect(token)}
        onDisconnectMac={() => macBridgeRef.current?.disconnect()}
        onRefreshMacApps={() => {
          void macBridgeRef.current?.sendCommand({ type: 'mac_list_apps' }).then((r) => {
            if (r.apps) {
              setMacOpenApps(r.apps);
              macOpenAppsRef.current = r.apps;
            }
          });
        }}
        onClose={() => setPermissionsOpen(false)}
        onToggleAppPermission={(app) =>
          setPermissions((p) => ({
            ...p,
            allowAppControl: { ...p.allowAppControl, [app]: !p.allowAppControl[app] },
          }))
        }
        onToggleMouseOverride={() =>
          setPermissions((p) => ({ ...p, mouseOverrideEnabled: !p.mouseOverrideEnabled }))
        }
        onToggleAutoClear={() =>
          setPermissions((p) => ({ ...p, autoClearAnnotations: !p.autoClearAnnotations }))
        }
        onToggleWakeWord={() =>
          setPermissions((p) => ({ ...p, wakeWordEnabled: !p.wakeWordEnabled }))
        }
        onRequestVoice={connectVoice}
        onRequestScreen={toggleScreenShare}
      />

      <ActivityDrawer
        open={historyOpen}
        entries={history}
        canUndo={undoCandidates.length > 0}
        onClose={() => setHistoryOpen(false)}
        onUndo={handleUndo}
        onClear={() => setHistory([])}
      />
    </main>
  );
}
