export interface MacCommandResult {
  ok: boolean;
  message?: string;
  error?: string;
  apps?: string[];
  base64Jpeg?: string;
}

type StatusHandler = (status: {
  connected: boolean;
  platform?: string;
  apps?: string[];
  error?: string;
}) => void;

export class MacBridgeClient {
  private ws: WebSocket | null = null;
  private pending = new Map<string, (res: MacCommandResult) => void>();
  private onStatus: StatusHandler;

  constructor(onStatus: StatusHandler) {
    this.onStatus = onStatus;
  }

  connect(token: string, port = 4199): void {
    this.disconnect();
    const cleaned = token.trim();
    if (!cleaned) {
      this.onStatus({ connected: false, error: 'Paste the pairing token from Terminal first.' });
      return;
    }

    try {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/mac`);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: cleaned }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            id?: string;
            platform?: string;
            apps?: string[];
            ok?: boolean;
            message?: string;
            error?: string;
            base64Jpeg?: string;
          };

          if (msg.type === 'auth_ok') {
            this.onStatus({ connected: true, platform: msg.platform, apps: msg.apps || [] });
          } else if (msg.type === 'auth_error') {
            this.onStatus({ connected: false, error: msg.message || 'Invalid pairing token.' });
            ws.close();
          } else if (msg.type === 'result' && msg.id) {
            const resolver = this.pending.get(msg.id);
            if (resolver) {
              this.pending.delete(msg.id);
              resolver({
                ok: Boolean(msg.ok),
                message: msg.message,
                error: msg.error,
                apps: msg.apps,
                base64Jpeg: msg.base64Jpeg,
              });
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        this.onStatus({
          connected: false,
          error: 'Could not reach the Mac companion on 127.0.0.1:4199. Make sure `npm run mac-agent` is running on your Mac.',
        });
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
          this.onStatus({ connected: false });
        }
      };
    } catch {
      this.onStatus({
        connected: false,
        error: 'WebSocket connection blocked by browser context. Open the app locally (http://localhost:3000) to connect to 127.0.0.1.',
      });
    }
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.pending.forEach((resolve) => resolve({ ok: false, error: 'Disconnected from Mac.' }));
    this.pending.clear();
    this.onStatus({ connected: false });
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  sendCommand(payload: Record<string, unknown>, timeoutMs = 12000): Promise<MacCommandResult> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve({
        ok: false,
        error: 'Mac companion is not connected. Open Permissions -> Mac Desktop Bridge to pair.',
      });
    }
    const id = `mac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'Mac command timed out.' });
      }, timeoutMs);

      this.pending.set(id, (res) => {
        window.clearTimeout(timer);
        resolve(res);
      });

      this.ws!.send(JSON.stringify({ id, ...payload }));
    });
  }
}
