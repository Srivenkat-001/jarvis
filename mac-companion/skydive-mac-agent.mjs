#!/usr/bin/env node
/**
 * Skydive macOS Companion Agent
 * Listens strictly on loopback (127.0.0.1:4199) with a random session pairing token.
 * Executes real macOS app/window/keyboard/mouse/screenshot actions using built-in OS tools.
 *
 * Requirements:
 *  - macOS
 *  - Node.js 18+
 *  - Grant Terminal (or your runner) "Accessibility" and "Screen Recording"
 *    in System Settings -> Privacy & Security.
 */

import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { WebSocketServer } from 'ws';

const execFileAsync = promisify(execFile);

const HOST = '127.0.0.1';
const PORT = Number(process.env.SKYDIVE_MAC_PORT || 4199);
const TOKEN = process.env.SKYDIVE_MAC_TOKEN || crypto.randomBytes(12).toString('hex');

if (process.platform !== 'darwin') {
  console.warn('\n[Skydive Mac Agent] Warning: This companion is designed for macOS (darwin). Running in check-only mode on', process.platform, '\n');
}

const SAFE_APP_NAME = /^[a-zA-Z0-9 ._+-]{1,64}$/;
const ALLOWED_MODIFIERS = new Set(['command', 'control', 'option', 'shift']);
const KEY_CODES = {
  return: 36,
  enter: 36,
  tab: 48,
  space: 49,
  delete: 51,
  backspace: 51,
  escape: 53,
  esc: 53,
  left: 123,
  right: 124,
  down: 125,
  up: 126,
};

function safeEqualToken(candidate) {
  if (typeof candidate !== 'string') return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function assertAppName(name) {
  if (typeof name !== 'string' || !SAFE_APP_NAME.test(name.trim())) {
    throw new Error('Invalid macOS app name.');
  }
  return name.trim();
}

function assertHttpUrl(raw) {
  const parsed = new URL(String(raw || ''));
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  return parsed.toString();
}

async function runOsa(script, args = []) {
  const { stdout } = await execFileAsync('/usr/bin/osascript', [
    '-e',
    script,
    ...args,
  ], { timeout: 10000 });
  return stdout.trim();
}

async function getScreenSize() {
  try {
    const out = await runOsa('tell application "Finder" to get bounds of window of desktop');
    const parts = out.split(',').map((s) => Number(s.trim()));
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3] };
    }
  } catch {
    // fallback
  }
  return { width: 1440, height: 900 };
}

async function listOpenApps() {
  if (process.platform !== 'darwin') return [];
  const out = await runOsa(
    'tell application "System Events" to get name of every process whose background only is false'
  );
  return out
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function openOrFocusApp(appName) {
  const name = assertAppName(appName);
  await execFileAsync('/usr/bin/open', ['-a', name], { timeout: 8000 });
  return { ok: true, message: `Opened ${name}` };
}

async function closeApp(appName, mode = 'quit') {
  const name = assertAppName(appName);
  if (mode === 'close_window') {
    await runOsa(
      `on run argv
        set appName to item 1 of argv
        tell application "System Events"
          tell process appName
            set frontmost to true
            keystroke "w" using {command down}
          end tell
        end tell
      end run`,
      [name]
    );
    return { ok: true, message: `Closed front window of ${name}` };
  }
  await runOsa(
    `on run argv
      set appName to item 1 of argv
      tell application appName to quit
    end run`,
    [name]
  );
  return { ok: true, message: `Quit ${name}` };
}

async function minimizeApp(appName) {
  const name = assertAppName(appName);
  await runOsa(
    `on run argv
      set appName to item 1 of argv
      tell application "System Events"
        tell process appName
          set frontmost to true
          try
            set value of attribute "AXMinimized" of window 1 to true
          on error
            keystroke "m" using {command down}
          end try
        end tell
      end tell
    end run`,
    [name]
  );
  return { ok: true, message: `Minimized ${name}` };
}

async function maximizeApp(appName) {
  const name = assertAppName(appName);
  const { width, height } = await getScreenSize();
  await runOsa(
    `on run argv
      set appName to item 1 of argv
      set w to (item 2 of argv) as integer
      set h to (item 3 of argv) as integer
      tell application appName to activate
      tell application "System Events"
        tell process appName
          try
            set position of window 1 to {0, 28}
            set size of window 1 to {w, h - 28}
          end try
        end tell
      end tell
    end run`,
    [name, String(width), String(height)]
  );
  return { ok: true, message: `Maximized ${name}` };
}

async function moveWindow(appName, x, y, width, height) {
  const name = assertAppName(appName);
  await runOsa(
    `on run argv
      set appName to item 1 of argv
      set px to (item 2 of argv) as integer
      set py to (item 3 of argv) as integer
      set pw to (item 4 of argv) as integer
      set ph to (item 5 of argv) as integer
      tell application appName to activate
      tell application "System Events"
        tell process appName
          set position of window 1 to {px, py}
          if pw > 100 and ph > 100 then
            set size of window 1 to {pw, ph}
          end if
        end tell
      end tell
    end run`,
    [
      name,
      String(Math.round(Number(x || 0))),
      String(Math.round(Number(y || 28))),
      String(Math.round(Number(width || 0))),
      String(Math.round(Number(height || 0))),
    ]
  );
  return { ok: true, message: `Moved window for ${name}` };
}

async function typeText(text) {
  const value = String(text ?? '');
  if (!value) throw new Error('Text cannot be empty.');
  // Copy to clipboard via pbcopy and paste with Cmd+V for Unicode safety and zero escaping bugs
  await new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/pbcopy', [], (err) => (err ? reject(err) : resolve(undefined)));
    child.stdin?.write(value);
    child.stdin?.end();
  });
  await runOsa('tell application "System Events" to keystroke "v" using {command down}');
  return { ok: true, message: `Typed ${value.length} characters` };
}

async function pressHotkey(key, modifiers = []) {
  const rawKey = String(key || '').trim().toLowerCase();
  const mods = (Array.isArray(modifiers) ? modifiers : [])
    .map((m) => String(m).toLowerCase())
    .filter((m) => ALLOWED_MODIFIERS.has(m))
    .map((m) => `${m} down`);

  const modClause = mods.length > 0 ? ` using {${mods.join(', ')}}` : '';
  if (rawKey in KEY_CODES) {
    await runOsa(`tell application "System Events" to key code ${KEY_CODES[rawKey]}${modClause}`);
  } else if (/^[a-z0-9]$/i.test(rawKey)) {
    await runOsa(
      `on run argv
        set k to item 1 of argv
        tell application "System Events" to keystroke k${modClause}
      end run`,
      [rawKey]
    );
  } else {
    throw new Error(`Unsupported key: ${rawKey}`);
  }
  return { ok: true, message: `Pressed ${[...modifiers, rawKey].join('+')}` };
}

async function clickAt(normX, normY, button = 'left', doubleClick = false) {
  const { width, height } = await getScreenSize();
  const px = Math.max(0, Math.min(width - 1, Math.round((Number(normX) / 1000) * width)));
  const py = Math.max(0, Math.min(height - 1, Math.round((Number(normY) / 1000) * height)));

  // Prefer cliclick if installed
  try {
    const cmd = button === 'right' ? `rc:${px},${py}` : doubleClick ? `dc:${px},${py}` : `c:${px},${py}`;
    await execFileAsync('cliclick', [cmd], { timeout: 6000 });
    return { ok: true, message: `Clicked (${px}, ${py})` };
  } catch {
    // Fallback to built-in Swift CoreGraphics if available
    const swiftCode = `
import CoreGraphics
let pt = CGPoint(x: ${px}, y: ${py})
let btn: CGMouseButton = ${button === 'right' ? '.right' : '.left'}
let downType: CGEventType = ${button === 'right' ? '.rightMouseDown' : '.leftMouseDown'}
let upType: CGEventType = ${button === 'right' ? '.rightMouseUp' : '.leftMouseUp'}
CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: pt, mouseButton: btn)?.post(tap: .cghidEventTap)
let d = CGEvent(mouseEventSource: nil, mouseType: downType, mouseCursorPosition: pt, mouseButton: btn)
let u = CGEvent(mouseEventSource: nil, mouseType: upType, mouseCursorPosition: pt, mouseButton: btn)
d?.post(tap: .cghidEventTap); u?.post(tap: .cghidEventTap)
${doubleClick ? 'd?.setIntegerValueField(.mouseEventClickState, value: 2); u?.setIntegerValueField(.mouseEventClickState, value: 2); d?.post(tap: .cghidEventTap); u?.post(tap: .cghidEventTap)' : ''}
`;
    try {
      await execFileAsync('/usr/bin/swift', ['-e', swiftCode], { timeout: 10000 });
      return { ok: true, message: `Clicked (${px}, ${py})` };
    } catch {
      throw new Error('Mouse clicks require either cliclick (`brew install cliclick`) or Xcode Command Line Tools (`xcode-select --install`).');
    }
  }
}

async function scrollScreen(deltaY) {
  const dy = Math.round(Number(deltaY || -400));
  const key = dy < 0 ? 'down' : 'up';
  const steps = Math.max(1, Math.min(8, Math.round(Math.abs(dy) / 150)));
  for (let i = 0; i < steps; i++) {
    await pressHotkey(key, []);
  }
  return { ok: true, message: `Scrolled ${key}` };
}

async function captureScreenshot() {
  const tmpFile = path.join(os.tmpdir(), `skydive-mac-${Date.now()}.jpg`);
  try {
    await execFileAsync('/usr/sbin/screencapture', ['-x', '-t', 'jpg', tmpFile], { timeout: 8000 });
    await execFileAsync('/usr/bin/sips', ['-Z', '1280', tmpFile], { timeout: 8000 });
    const data = fs.readFileSync(tmpFile).toString('base64');
    return { ok: true, base64Jpeg: data };
  } finally {
    fs.unlink(tmpFile, () => {});
  }
}

async function handleMacCommand(cmd) {
  if (process.platform !== 'darwin') {
    throw new Error('This command must be run locally on macOS.');
  }
  switch (cmd.type) {
    case 'mac_list_apps':
      return { ok: true, apps: await listOpenApps() };
    case 'mac_open_app':
      return await openOrFocusApp(cmd.appName);
    case 'mac_close_app':
      return await closeApp(cmd.appName, cmd.closeMode || 'quit');
    case 'mac_minimize_app':
      return await minimizeApp(cmd.appName);
    case 'mac_maximize_app':
      return await maximizeApp(cmd.appName);
    case 'mac_move_window':
      return await moveWindow(cmd.appName, cmd.x, cmd.y, cmd.width, cmd.height);
    case 'mac_type_text':
      return await typeText(cmd.text);
    case 'mac_press_hotkey':
      return await pressHotkey(cmd.key, cmd.modifiers || []);
    case 'mac_click':
      return await clickAt(cmd.x, cmd.y, cmd.button || 'left', Boolean(cmd.doubleClick));
    case 'mac_scroll':
      return await scrollScreen(cmd.deltaY);
    case 'mac_screenshot':
      return await captureScreenshot();
    case 'mac_open_url': {
      const url = assertHttpUrl(cmd.url);
      await execFileAsync('/usr/bin/open', [url], { timeout: 6000 });
      return { ok: true, message: `Opened ${url}` };
    }
    default:
      throw new Error(`Unknown macOS command: ${String(cmd.type)}`);
  }
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, service: 'skydive-mac-agent', platform: process.platform }));
});

const wss = new WebSocketServer({ server, path: '/mac' });

wss.on('connection', (ws) => {
  let authenticated = false;

  const authTimer = setTimeout(() => {
    if (!authenticated) ws.close(4001, 'Auth timeout');
  }, 5000);

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      return;
    }

    if (msg.type === 'auth') {
      if (!safeEqualToken(msg.token)) {
        ws.send(JSON.stringify({ type: 'auth_error', message: 'Invalid pairing token.' }));
        ws.close(4003, 'Unauthorized');
        return;
      }
      authenticated = true;
      clearTimeout(authTimer);
      const apps = await listOpenApps().catch(() => []);
      ws.send(JSON.stringify({ type: 'auth_ok', platform: process.platform, apps }));
      return;
    }

    if (!authenticated) {
      ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated.' }));
      return;
    }

    try {
      const result = await handleMacCommand(msg);
      ws.send(JSON.stringify({ type: 'result', id: msg.id, ...result }));
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: 'result',
          id: msg.id,
          ok: false,
          error: err instanceof Error ? err.message : 'Command failed',
        })
      );
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimer);
  });
});

server.listen(PORT, HOST, () => {
  console.log('\n──────────────────────────────────────────────────');
  console.log('  Skydive macOS Companion Agent is running');
  console.log(`  Endpoint:      ws://${HOST}:${PORT}/mac`);
  console.log(`  Pairing Token: ${TOKEN}`);
  console.log('──────────────────────────────────────────────────');
  console.log('1. Paste the Pairing Token into Skydive -> Permissions -> Mac Desktop Bridge.');
  console.log('2. Grant Terminal Accessibility & Screen Recording permissions in macOS');
  console.log('   System Settings -> Privacy & Security when prompted.');
  console.log('3. Optional for instant mouse clicks: brew install cliclick\n');
});
