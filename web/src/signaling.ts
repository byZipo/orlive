type Handler = (msg: any) => void;

export class SignalingClient {
  private ws?: WebSocket;
  private handlers = new Map<string, Handler[]>();
  private closedByUser = false;
  private retryMs = 1000;

  constructor(
    private sessionId: number,
    private token: string,
  ) {}

  on(type: string, handler: Handler) {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      this.retryMs = 1000;
      this.send({ type: "join", sessionId: this.sessionId, token: this.token });
      this.emit({ type: "open" });
    };
    ws.onmessage = (ev) => this.emit(JSON.parse(ev.data));
    ws.onclose = () => {
      this.emit({ type: "disconnected" });
      if (this.closedByUser) return;
      setTimeout(() => this.connect(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 10_000);
    };
  }

  send(msg: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  close() {
    this.closedByUser = true;
    this.ws?.close();
  }

  private emit(msg: { type: string }) {
    for (const h of this.handlers.get(msg.type) ?? []) h(msg);
  }
}
