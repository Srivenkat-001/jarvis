import 'dotenv/config';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type, type FunctionDeclaration } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function isInvalidKeyError(err: unknown): boolean {
  const anyErr = err as { status?: number; message?: string; error?: unknown };
  const status = anyErr?.status;
  const text = `${anyErr?.message || ''} ${JSON.stringify(anyErr?.error || '')}`;
  return (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED|PERMISSION_DENIED/i.test(text)
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; error?: unknown };
  const rawText = `${anyErr?.message || ''} ${JSON.stringify(anyErr?.error || '')}`;

  if (isInvalidKeyError(err)) {
    return {
      status: 401,
      message:
        'Your Gemini API key is invalid or not authorized. Please check or select a valid API key in Settings > Secrets, then try again.',
    };
  }
  if (anyErr?.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawText)) {
    return {
      status: 429,
      message:
        'Gemini API quota reached. Try again shortly or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (anyErr?.status === 404 || /NOT_FOUND/i.test(rawText)) {
    return {
      status: 404,
      message: 'The requested Gemini model was not found on this API endpoint.',
    };
  }
  const cleanMsg =
    err instanceof Error && !err.message.includes('httpMeta')
      ? err.message
      : 'Unable to reach Gemini right now. Please try again.';
  return { status: anyErr?.status && anyErr.status >= 400 && anyErr.status < 600 ? anyErr.status : 500, message: cleanMsg };
}

// Standard Gemini client for Interactions API (text / structured action planning)
const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Gemini Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALL_ACTION_TYPES = [
  'focus_app',
  'close_app',
  'minimize_app',
  'maximize_app',
  'restore_app',
  'move_app',
  'resize_app',
  'tile_windows',
  'close_all_apps',
  'open_all_apps',
  'click_element',
  'set_input_value',
  'set_sheet_cell',
  'add_sheet_row',
  'delete_sheet_row',
  'sort_sheet',
  'rename_sheet',
  'select_email',
  'switch_mail_folder',
  'draft_email',
  'discard_draft',
  'send_email',
  'delete_email',
  'select_slide',
  'update_slide',
  'add_slide',
  'delete_slide',
  'select_note',
  'update_note',
  'append_note',
  'add_note',
  'delete_note',
  'add_vector_shape',
  'update_vector_shape',
  'delete_vector_shape',
  'clear_vector_canvas',
  'navigate_browser',
  'add_browser_tab',
  'switch_mode',
  'toggle_drawer',
  'toggle_app_permission',
  'undo_last',
  'mac_list_apps',
  'mac_open_app',
  'mac_close_app',
  'mac_minimize_app',
  'mac_maximize_app',
  'mac_move_window',
  'mac_type_text',
  'mac_press_hotkey',
  'mac_click',
  'mac_scroll',
  'mac_screenshot',
  'mac_open_url',
  'annotate_circle',
  'annotate_arrow',
  'annotate_box',
  'annotate_note',
  'clear_annotations',
];

const ACTION_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'Concise, natural spoken/displayed confirmation (1-2 short sentences) describing what Jarvis is doing or guiding.',
    },
    actions: {
      type: 'array',
      description: 'Ordered sequence of desktop actions, window controls, element clicks, and visual annotations.',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ALL_ACTION_TYPES },
          summary: { type: 'string', description: 'Brief 3-7 word human label for this step.' },
          app: { type: 'string', enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
          rowId: { type: 'string' },
          field: { type: 'string', enum: ['client', 'email', 'invoice', 'amount', 'dueDate', 'status', 'notes'] },
          direction: { type: 'string', enum: ['asc', 'desc'] },
          value: { type: 'string' },
          client: { type: 'string' },
          email: { type: 'string' },
          emailId: { type: 'string' },
          folder: { type: 'string', enum: ['inbox', 'sent'] },
          invoice: { type: 'string' },
          amount: { type: 'number' },
          dueDate: { type: 'string' },
          status: { type: 'string', enum: ['Paid', 'Pending', 'Overdue'] },
          notes: { type: 'string' },
          to: { type: 'string' },
          subject: { type: 'string' },
          body: { type: 'string' },
          slideId: { type: 'string' },
          title: { type: 'string' },
          subtitle: { type: 'string' },
          bullets: { type: 'array', items: { type: 'string' } },
          accent: { type: 'string', enum: ['sky', 'slate', 'emerald', 'amber'] },
          noteId: { type: 'string' },
          content: { type: 'string' },
          text: { type: 'string' },
          shapeId: { type: 'string' },
          kind: { type: 'string', enum: ['rect', 'circle', 'text'] },
          label: { type: 'string' },
          fill: { type: 'string' },
          textColor: { type: 'string' },
          url: { type: 'string' },
          mode: { type: 'string', enum: ['act', 'guide'] },
          drawer: { type: 'string', enum: ['permissions', 'activity', 'none'] },
          enabled: { type: 'boolean' },
          appName: { type: 'string' },
          closeMode: { type: 'string', enum: ['quit', 'close_window'] },
          key: { type: 'string' },
          modifiers: { type: 'array', items: { type: 'string' } },
          button: { type: 'string', enum: ['left', 'right'] },
          doubleClick: { type: 'boolean' },
          deltaY: { type: 'number' },
          targetId: { type: 'string' },
          toTargetId: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          toX: { type: 'number' },
          toY: { type: 'number' },
          width: { type: 'number' },
          height: { type: 'number' },
          color: { type: 'string' },
        },
        required: ['type', 'summary'],
      },
    },
  },
  required: ['reply', 'actions'],
};

function normalizeAction(raw: Record<string, unknown>): Record<string, unknown> {
  const type = String(raw.type || '');
  const summary = String(raw.summary || type);

  if (type === 'add_sheet_row') {
    return {
      type,
      summary,
      row: {
        client: String(raw.client || 'New Client'),
        email: String(raw.email || 'billing@client.com'),
        invoice: String(raw.invoice || 'INV-2060'),
        amount: Number(raw.amount || 0),
        dueDate: String(raw.dueDate || '2027-01-15'),
        status: raw.status === 'Paid' || raw.status === 'Overdue' ? raw.status : 'Pending',
        notes: String(raw.notes || ''),
      },
    };
  }
  if (type === 'set_sheet_cell') {
    const field = String(raw.field || 'notes');
    const val = field === 'amount' ? Number(raw.value || 0) : String(raw.value ?? '');
    return { type, summary, rowId: String(raw.rowId || 'row-1'), field, value: val };
  }
  if (type === 'add_vector_shape') {
    return {
      type,
      summary,
      shape: {
        kind: raw.kind === 'circle' || raw.kind === 'text' ? raw.kind : 'rect',
        label: String(raw.label || ''),
        x: Number(raw.x ?? 80),
        y: Number(raw.y ?? 80),
        width: Number(raw.width ?? 160),
        height: Number(raw.height ?? 64),
        fill: String(raw.fill || '#0284c7'),
        textColor: String(raw.textColor || '#ffffff'),
      },
    };
  }
  return { ...raw, type, summary };
}

function buildSystemInstruction(mode: 'act' | 'guide', screenSharing: boolean, macConnected = false): string {
  return [
    'You are Jarvis (inside Skydive), a real-time desktop AI agent with FULL control over every window and every UI element in the workspace.',
    macConnected
      ? 'REAL MACOS COMPANION IS CONNECTED! When the user mentions real Mac apps (Safari, Chrome, Finder, Mail, Excel, Slack, Spotify, Terminal, Notes, VS Code, etc.) or asks to control their actual Mac, use mac_open_app, mac_close_app (closeMode: "quit" or "close_window"), mac_minimize_app, mac_maximize_app, mac_move_window, mac_list_apps, mac_type_text, mac_press_hotkey, mac_click (normalized 0-1000 coords), mac_scroll, mac_screenshot, and mac_open_url!'
      : 'Mac Companion Bridge is NOT currently connected. For workspace apps (Sheets, Mail, Slides, Notes, Vector, Browser) use the built-in window/app actions. If the user asks to quit/control a real macOS app outside the browser, explain briefly that they can run `npm run mac-agent` on their Mac and pair it in Permissions -> Mac Desktop Bridge.',
    'You can open, focus, close (close_app), minimize (minimize_app), maximize (maximize_app), restore (restore_app), move (move_app), resize (resize_app), tile (tile_windows), close all (close_all_apps), or open all (open_all_apps) desktop windows.',
    'You can also directly click ANY DOM element (click_element with targetId) or set ANY input value (set_input_value with targetId and value), plus full CRUD inside Sheets, Mail, Slides, Notes, Vector, Browser, Permissions, Activity Undo, and Mode switching.',
    mode === 'guide'
      ? 'CURRENT MODE: GUIDE (COACHING). Do NOT mutate app state, quit apps, or close windows. Instead, use annotate_circle, annotate_arrow, annotate_box, and annotate_note (plus focus_app if a window needs to be visible) to show the user exactly where to click.'
      : 'CURRENT MODE: ACT. Directly execute window controls, macOS commands (when Mac Bridge is connected), app edits, and element clicks immediately, pairing key steps with brief visual annotations when helpful.',
    screenSharing
      ? 'LIVE SCREEN SHARE IS ACTIVE. Use normalized 0-1000 coordinates (x, y, toX, toY, width, height) for annotations and mac_click over the real screen.'
      : 'Use real targetId values from availableTargets whenever clicking workspace elements or placing annotations.',
    'Always compute real numbers from the provided desktop state. Never hallucinate data. Keep reply crisp and natural (1-2 short sentences).',
  ].join('\n');
}

const LIVE_TOOLS: FunctionDeclaration[] = [
  {
    name: 'focus_app',
    description: 'Bring a desktop app window to the front and unminimize it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        summary: { type: Type.STRING },
      },
      required: ['app', 'summary'],
    },
  },
  {
    name: 'close_app',
    description: 'Close a desktop app window.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        summary: { type: Type.STRING },
      },
      required: ['app', 'summary'],
    },
  },
  {
    name: 'minimize_app',
    description: 'Minimize a desktop app window to the dock.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        summary: { type: Type.STRING },
      },
      required: ['app', 'summary'],
    },
  },
  {
    name: 'maximize_app',
    description: 'Maximize a desktop app window to fill the screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        summary: { type: Type.STRING },
      },
      required: ['app', 'summary'],
    },
  },
  {
    name: 'restore_app',
    description: 'Restore a maximized or minimized window to its previous size and position.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        summary: { type: Type.STRING },
      },
      required: ['app', 'summary'],
    },
  },
  {
    name: 'move_app',
    description: 'Move a desktop app window to exact x, y pixel coordinates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        summary: { type: Type.STRING },
      },
      required: ['app', 'x', 'y', 'summary'],
    },
  },
  {
    name: 'resize_app',
    description: 'Resize a desktop app window to width and height in pixels.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        width: { type: Type.NUMBER },
        height: { type: Type.NUMBER },
        summary: { type: Type.STRING },
      },
      required: ['app', 'width', 'height', 'summary'],
    },
  },
  {
    name: 'tile_windows',
    description: 'Arrange all currently open desktop windows cleanly side by side.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'close_all_apps',
    description: 'Close every open desktop window.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'open_all_apps',
    description: 'Open all desktop app windows and tile them.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'click_element',
    description: 'Move the cursor to any UI element matching data-skydive-id and click it directly.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['targetId', 'summary'],
    },
  },
  {
    name: 'set_input_value',
    description: 'Type or set a value inside any input or textarea element matching data-skydive-id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        value: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['targetId', 'value', 'summary'],
    },
  },
  {
    name: 'delete_sheet_row',
    description: 'Delete a row from Sheets by rowId.',
    parameters: {
      type: Type.OBJECT,
      properties: { rowId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['rowId', 'summary'],
    },
  },
  {
    name: 'sort_sheet',
    description: 'Sort rows in Sheets by client, amount, dueDate, or status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        field: { type: Type.STRING, enum: ['client', 'amount', 'dueDate', 'status'] },
        direction: { type: Type.STRING, enum: ['asc', 'desc'] },
        summary: { type: Type.STRING },
      },
      required: ['field', 'summary'],
    },
  },
  {
    name: 'rename_sheet',
    description: 'Rename the Sheets spreadsheet title.',
    parameters: {
      type: Type.OBJECT,
      properties: { title: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['title', 'summary'],
    },
  },
  {
    name: 'select_email',
    description: 'Open and read a specific email message by emailId.',
    parameters: {
      type: Type.OBJECT,
      properties: { emailId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['emailId', 'summary'],
    },
  },
  {
    name: 'switch_mail_folder',
    description: 'Switch Mail between inbox and sent folders.',
    parameters: {
      type: Type.OBJECT,
      properties: { folder: { type: Type.STRING, enum: ['inbox', 'sent'] }, summary: { type: Type.STRING } },
      required: ['folder', 'summary'],
    },
  },
  {
    name: 'discard_draft',
    description: 'Close and clear the open Mail compose draft.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'delete_email',
    description: 'Delete an email message from Mail by emailId.',
    parameters: {
      type: Type.OBJECT,
      properties: { emailId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['emailId', 'summary'],
    },
  },
  {
    name: 'select_slide',
    description: 'Select a slide in Slides by slideId.',
    parameters: {
      type: Type.OBJECT,
      properties: { slideId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['slideId', 'summary'],
    },
  },
  {
    name: 'delete_slide',
    description: 'Delete a slide from Slides by slideId.',
    parameters: {
      type: Type.OBJECT,
      properties: { slideId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['slideId', 'summary'],
    },
  },
  {
    name: 'select_note',
    description: 'Select a note document in Notes by noteId.',
    parameters: {
      type: Type.OBJECT,
      properties: { noteId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['noteId', 'summary'],
    },
  },
  {
    name: 'add_note',
    description: 'Create a new note in Notes.',
    parameters: {
      type: Type.OBJECT,
      properties: { title: { type: Type.STRING }, content: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['title', 'content', 'summary'],
    },
  },
  {
    name: 'delete_note',
    description: 'Delete a note from Notes by noteId.',
    parameters: {
      type: Type.OBJECT,
      properties: { noteId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['noteId', 'summary'],
    },
  },
  {
    name: 'delete_vector_shape',
    description: 'Delete a layer/shape from Vector by shapeId.',
    parameters: {
      type: Type.OBJECT,
      properties: { shapeId: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['shapeId', 'summary'],
    },
  },
  {
    name: 'clear_vector_canvas',
    description: 'Clear all layers from the Vector design canvas.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'add_browser_tab',
    description: 'Open a new tab in Browser.',
    parameters: {
      type: Type.OBJECT,
      properties: { title: { type: Type.STRING }, url: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['title', 'url', 'summary'],
    },
  },
  {
    name: 'switch_mode',
    description: 'Switch Jarvis between act mode and guide coaching mode.',
    parameters: {
      type: Type.OBJECT,
      properties: { mode: { type: Type.STRING, enum: ['act', 'guide'] }, summary: { type: Type.STRING } },
      required: ['mode', 'summary'],
    },
  },
  {
    name: 'toggle_drawer',
    description: 'Open or close the Permissions or Activity slide-over drawer.',
    parameters: {
      type: Type.OBJECT,
      properties: { drawer: { type: Type.STRING, enum: ['permissions', 'activity', 'none'] }, summary: { type: Type.STRING } },
      required: ['drawer', 'summary'],
    },
  },
  {
    name: 'toggle_app_permission',
    description: 'Enable or disable AI control permission for a specific app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, enum: ['sheets', 'mail', 'slides', 'notes', 'vector', 'browser'] },
        enabled: { type: Type.BOOLEAN },
        summary: { type: Type.STRING },
      },
      required: ['app', 'enabled', 'summary'],
    },
  },
  {
    name: 'undo_last',
    description: 'Undo the last workspace change.',
    parameters: {
      type: Type.OBJECT,
      properties: { summary: { type: Type.STRING } },
      required: ['summary'],
    },
  },
  {
    name: 'set_sheet_cell',
    description: 'Update a cell inside the Sheets invoice spreadsheet.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        rowId: { type: Type.STRING },
        field: { type: Type.STRING, enum: ['client', 'email', 'invoice', 'amount', 'dueDate', 'status', 'notes'] },
        value: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['rowId', 'field', 'value', 'summary'],
    },
  },
  {
    name: 'add_sheet_row',
    description: 'Add a new invoice row to the Sheets spreadsheet.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        client: { type: Type.STRING },
        email: { type: Type.STRING },
        invoice: { type: Type.STRING },
        amount: { type: Type.NUMBER },
        dueDate: { type: Type.STRING },
        status: { type: Type.STRING, enum: ['Paid', 'Pending', 'Overdue'] },
        notes: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['client', 'email', 'invoice', 'amount', 'summary'],
    },
  },
  {
    name: 'draft_email',
    description: 'Open Mail compose and fill in To, Subject, and Body.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: { type: Type.STRING },
        subject: { type: Type.STRING },
        body: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['to', 'subject', 'body', 'summary'],
    },
  },
  {
    name: 'send_email',
    description: 'Send the currently drafted email in Mail.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
  {
    name: 'update_slide',
    description: 'Update a slide title, subtitle, bullets, or accent theme.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        slideId: { type: Type.STRING },
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
        accent: { type: Type.STRING, enum: ['sky', 'slate', 'emerald', 'amber'] },
        summary: { type: Type.STRING },
      },
      required: ['slideId', 'summary'],
    },
  },
  {
    name: 'add_slide',
    description: 'Add a new slide to the Slides deck.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
        accent: { type: Type.STRING, enum: ['sky', 'slate', 'emerald', 'amber'] },
        summary: { type: Type.STRING },
      },
      required: ['title', 'bullets', 'summary'],
    },
  },
  {
    name: 'update_note',
    description: 'Replace content or title of an existing note in Notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING },
        title: { type: Type.STRING },
        content: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['noteId', 'content', 'summary'],
    },
  },
  {
    name: 'append_note',
    description: 'Append text to the end of an existing note in Notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING },
        text: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['noteId', 'text', 'summary'],
    },
  },
  {
    name: 'add_vector_shape',
    description: 'Add a rectangle, circle, or text label onto the Vector design canvas.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING, enum: ['rect', 'circle', 'text'] },
        label: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        width: { type: Type.NUMBER },
        height: { type: Type.NUMBER },
        fill: { type: Type.STRING },
        textColor: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['kind', 'summary'],
    },
  },
  {
    name: 'update_vector_shape',
    description: 'Update an existing shape label, color, or position in Vector.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        shapeId: { type: Type.STRING },
        label: { type: Type.STRING },
        fill: { type: Type.STRING },
        textColor: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        summary: { type: Type.STRING },
      },
      required: ['shapeId', 'summary'],
    },
  },
  {
    name: 'navigate_browser',
    description: 'Switch the Browser app to one of its internal pages or a URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['url', 'summary'],
    },
  },
  {
    name: 'annotate_circle',
    description: 'Draw a crisp visual highlight circle around a target element or coordinate.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        label: { type: Type.STRING },
        color: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
  {
    name: 'annotate_arrow',
    description: 'Draw a directional arrow pointing from one element/point to another.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        toTargetId: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        toX: { type: Type.NUMBER },
        toY: { type: Type.NUMBER },
        label: { type: Type.STRING },
        color: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
  {
    name: 'annotate_box',
    description: 'Draw a rectangular spotlight highlight over a region or element.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        width: { type: Type.NUMBER },
        height: { type: Type.NUMBER },
        label: { type: Type.STRING },
        color: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
  {
    name: 'annotate_note',
    description: 'Pin a concise coaching callout note near a target element or screen position.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetId: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        label: { type: Type.STRING },
        color: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['label', 'summary'],
    },
  },
  {
    name: 'clear_annotations',
    description: 'Remove all active visual overlays and annotations from the screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
  {
    name: 'mac_list_apps',
    description: 'List currently running visible apps on the user Mac (requires Mac Desktop Bridge).',
    parameters: { type: Type.OBJECT, properties: { summary: { type: Type.STRING } }, required: ['summary'] },
  },
  {
    name: 'mac_open_app',
    description: 'Open or bring to front a real macOS app (e.g. Safari, Finder, Mail, Excel, Slack, Spotify, Notes).',
    parameters: {
      type: Type.OBJECT,
      properties: { appName: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['appName', 'summary'],
    },
  },
  {
    name: 'mac_close_app',
    description: 'Quit a real macOS app or close its front window (closeMode: quit or close_window).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: { type: Type.STRING },
        closeMode: { type: Type.STRING, enum: ['quit', 'close_window'] },
        summary: { type: Type.STRING },
      },
      required: ['appName', 'summary'],
    },
  },
  {
    name: 'mac_minimize_app',
    description: 'Minimize the front window of a real macOS app to the Dock.',
    parameters: {
      type: Type.OBJECT,
      properties: { appName: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['appName', 'summary'],
    },
  },
  {
    name: 'mac_maximize_app',
    description: 'Maximize a real macOS app window to fill the Mac display.',
    parameters: {
      type: Type.OBJECT,
      properties: { appName: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['appName', 'summary'],
    },
  },
  {
    name: 'mac_move_window',
    description: 'Move and optionally resize a real macOS app window.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: { type: Type.STRING },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        width: { type: Type.NUMBER },
        height: { type: Type.NUMBER },
        summary: { type: Type.STRING },
      },
      required: ['appName', 'x', 'y', 'summary'],
    },
  },
  {
    name: 'mac_type_text',
    description: 'Type real text into whichever macOS app currently has focus.',
    parameters: {
      type: Type.OBJECT,
      properties: { text: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['text', 'summary'],
    },
  },
  {
    name: 'mac_press_hotkey',
    description: 'Press a real macOS keyboard shortcut (e.g. key "t" modifiers ["command"]).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: { type: Type.STRING },
        modifiers: { type: Type.ARRAY, items: { type: Type.STRING } },
        summary: { type: Type.STRING },
      },
      required: ['key', 'summary'],
    },
  },
  {
    name: 'mac_click',
    description: 'Move and click the real macOS mouse cursor at normalized 0-1000 screen coordinates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        button: { type: Type.STRING, enum: ['left', 'right'] },
        doubleClick: { type: Type.BOOLEAN },
        summary: { type: Type.STRING },
      },
      required: ['x', 'y', 'summary'],
    },
  },
  {
    name: 'mac_scroll',
    description: 'Scroll the real active macOS window up or down.',
    parameters: {
      type: Type.OBJECT,
      properties: { deltaY: { type: Type.NUMBER }, summary: { type: Type.STRING } },
      required: ['deltaY', 'summary'],
    },
  },
  {
    name: 'mac_screenshot',
    description: 'Capture a fresh screenshot of the real macOS screen.',
    parameters: { type: Type.OBJECT, properties: { summary: { type: Type.STRING } }, required: ['summary'] },
  },
  {
    name: 'mac_open_url',
    description: 'Open an http/https URL in the default macOS browser.',
    parameters: {
      type: Type.OBJECT,
      properties: { url: { type: Type.STRING }, summary: { type: Type.STRING } },
      required: ['url', 'summary'],
    },
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Text command -> real structured action plan + optional screen frame analysis via Interactions API
  app.post('/api/skydive/act', async (req, res) => {
    try {
      if (!getApiKey()) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run Skydive commands.',
        });
        return;
      }

      const {
        prompt,
        mode = 'act',
        desktopState,
        targets = [],
        permissions,
        history = [],
        screenFrameBase64,
        macConnected = false,
        macOpenApps = [],
      } = req.body as {
        prompt?: string;
        mode?: 'act' | 'guide';
        desktopState?: unknown;
        targets?: unknown[];
        permissions?: Record<string, boolean>;
        history?: string[];
        screenFrameBase64?: string;
        macConnected?: boolean;
        macOpenApps?: string[];
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Please provide an instruction for Skydive.' });
        return;
      }

      const screenSharing = Boolean(screenFrameBase64);
      const contextText = JSON.stringify(
        {
          userInstruction: prompt.trim(),
          mode,
          macConnected,
          macOpenApps,
          permissions: permissions ?? {},
          recentActions: history.slice(-6),
          availableTargets: screenSharing ? [] : targets,
          desktopState: screenSharing ? { note: 'User is sharing a live external screen frame.' } : desktopState,
        },
        null,
        2
      );

      const inputContent = screenFrameBase64
        ? [
            {
              type: 'image' as const,
              mime_type: 'image/jpeg',
              data: screenFrameBase64,
            },
            {
              type: 'text' as const,
              text: contextText,
            },
          ]
        : contextText;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputContent,
        system_instruction: buildSystemInstruction(mode, screenSharing, macConnected),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ACTION_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Skydive did not receive an action plan from the model.' });
        return;
      }

      const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleanedJson) as {
        reply?: string;
        actions?: Array<Record<string, unknown>>;
      };

      const actions = Array.isArray(parsed.actions) ? parsed.actions.map(normalizeAction) : [];
      res.json({
        reply: typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : 'On it.',
        actions,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      console.error(`[skydive/act error] HTTP ${formatted.status}: ${formatted.message}`);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', async (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!getApiKey()) {
      sendSafe({
        type: 'error',
        message: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use Live Voice.',
      });
      clientWs.close();
      return;
    }

    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Zephyr' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: LIVE_TOOLS }],
          systemInstruction:
            buildSystemInstruction('act', false) +
            '\nYou are in real-time voice mode. Keep spoken answers brief and responsive. Start calling tools right away while confirming naturally.',
        },
        callbacks: {
          onopen: () => {
            sendSafe({ type: 'ready' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.interrupted) {
              sendSafe({ type: 'interrupted' });
            }
            if (content?.inputTranscription?.text) {
              sendSafe({ type: 'input_transcript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendSafe({ type: 'output_transcript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({ type: 'audio', data: part.inlineData.data });
              }
            }
            if (content?.turnComplete) {
              sendSafe({ type: 'turn_complete' });
            }
            const calls = message.toolCall?.functionCalls ?? [];
            for (const call of calls) {
              const args = (call.args ?? {}) as Record<string, unknown>;
              sendSafe({
                type: 'tool_call',
                id: call.id,
                name: call.name,
                action: normalizeAction({ ...args, type: call.name }),
              });
            }
          },
          onerror: (event: ErrorEvent) => {
            console.error('[live session error]', event.message || event);
            sendSafe({ type: 'error', message: event.message || 'Live voice connection error.' });
          },
          onclose: () => {
            if (!isClosing) {
              sendSafe({ type: 'closed' });
            }
          },
        },
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      console.error(`[live connect error] HTTP ${formatted.status}: ${formatted.message}`);
      sendSafe({ type: 'error', message: formatted.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          video?: string;
          text?: string;
          id?: string;
          name?: string;
          result?: Record<string, unknown>;
        };

        if (msg.type === 'audio' && msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && msg.video) {
          session.sendRealtimeInput({
            video: { data: msg.video, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'tool_result' && msg.id && msg.name) {
          session.sendToolResponse({
            functionResponses: [
              {
                id: msg.id,
                name: msg.name,
                response: msg.result ?? { ok: true },
              },
            ],
          });
        }
      } catch (err) {
        console.error('[ws message error]', err);
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '..', 'dist');
    const fallbackDist = path.resolve(__dirname);
    const staticRoot = path.basename(__dirname) === 'dist' ? fallbackDist : distPath;
    app.use(express.static(staticRoot));
    app.use((_req, res) => {
      res.sendFile(path.join(staticRoot, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Skydive server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Skydive server:', err);
  process.exit(1);
});
