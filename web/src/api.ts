export type Role = "surgeon" | "moderator" | "viewer";

export interface User {
  sub: string;
  name: string;
  role: Role;
  sessionId?: number;
}

export interface Session {
  id: number;
  title: string;
  surgeonName: string;
  patientName?: string;
  status: "scheduled" | "live" | "ended";
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  recordingUrl: string | null;
}

const TOKEN_KEY = "orlive.token";
const USER_KEY = "orlive.user";

export const auth = {
  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user(): User | null {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  },
  save(token: string, user: User) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

async function request<T>(method: string, path: string, body?: unknown, token = auth.token): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (body instanceof Blob) {
    headers["Content-Type"] = body.type || "application/octet-stream";
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("POST", "/login", { username, password }),
  iceServers: () => request<RTCIceServer[]>("GET", "/ice-servers"),
  sessions: () => request<Session[]>("GET", "/sessions"),
  session: (id: number, token?: string) => request<Session>("GET", `/sessions/${id}`, undefined, token ?? auth.token),
  createSession: (title: string, patientName: string) =>
    request<Session>("POST", "/sessions", { title, patientName }),
  start: (id: number) => request("POST", `/sessions/${id}/start`),
  end: (id: number) => request("POST", `/sessions/${id}/end`),
  uploadRecording: (id: number, blob: Blob) =>
    request<{ recordingUrl: string }>("POST", `/sessions/${id}/recording`, blob),
  createInvite: (id: number) =>
    request<{ token: string; url: string; expiresAt: string }>("POST", `/sessions/${id}/invites`),
  shareReplay: (id: number) => request<{ url: string }>("POST", `/sessions/${id}/share`),
  sharedReplay: (shareToken: string) => request<Session>("GET", `/shared/${shareToken}`, undefined, null),
  redeemInvite: (token: string, name: string) =>
    request<{ token: string; user: User; sessionId: number }>("POST", "/invites/redeem", { token, name }, null),
};

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

export function $(selector: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw new Error(`Missing element ${selector}`);
  return node;
}
