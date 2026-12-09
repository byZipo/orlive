import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import express, { Router } from "express";
import { checkPassword, requireAuth, signToken, type Role } from "./auth.ts";
import { config, ROOT } from "./config.ts";
import { db } from "./db.ts";
import { getIceServers } from "./turn.ts";

export const recordingsDir = resolve(ROOT, config.recordingsDir);
mkdirSync(recordingsDir, { recursive: true });

interface SessionRow {
  id: number;
  surgeon_id: number;
  surgeon_name: string;
  title: string;
  patient_name: string;
  status: "scheduled" | "live" | "ended";
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  recording_file: string | null;
}

const SESSION_SELECT = `
  SELECT s.*, u.display_name AS surgeon_name
  FROM sessions s JOIN users u ON u.id = s.surgeon_id`;

function toSessionDto(row: SessionRow, role: Role) {
  return {
    id: row.id,
    title: row.title,
    surgeonName: row.surgeon_name,
    patientName: role === "viewer" ? undefined : row.patient_name,
    status: row.status,
    createdAt: row.created_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    recordingUrl: row.recording_file ? `/recordings/${row.recording_file}` : null,
  };
}

export const api = Router();
api.use(express.json());

api.post("/login", (req, res) => {
  const { username, password } = req.body ?? {};
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(String(username ?? "")) as
    | { id: number; display_name: string; role: Role; password_hash: string }
    | undefined;
  if (!user || !checkPassword(String(password ?? ""), user.password_hash)) {
    return res.status(401).json({ error: "Wrong username or password" });
  }
  const claims = { sub: String(user.id), name: user.display_name, role: user.role };
  res.json({ token: signToken(claims), user: claims });
});

api.get("/me", requireAuth(), (req, res) => res.json(req.user));

api.get("/ice-servers", async (_req, res) => {
  res.json(await getIceServers());
});

api.get("/sessions", requireAuth("surgeon", "moderator"), (req, res) => {
  const rows = db.prepare(`${SESSION_SELECT} ORDER BY s.created_at DESC, s.id DESC`).all() as unknown as SessionRow[];
  res.json(rows.map((r) => toSessionDto(r, req.user!.role)));
});

api.post("/sessions", requireAuth("surgeon"), (req, res) => {
  const title = String(req.body?.title ?? "").trim();
  const patientName = String(req.body?.patientName ?? "").trim();
  if (!title || !patientName) return res.status(400).json({ error: "title and patientName are required" });
  const result = db
    .prepare("INSERT INTO sessions (surgeon_id, title, patient_name) VALUES (?, ?, ?)")
    .run(Number(req.user!.sub), title, patientName);
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(result.lastInsertRowid) as unknown as SessionRow;
  res.status(201).json(toSessionDto(row, req.user!.role));
});

api.get("/sessions/:id", requireAuth(), (req, res) => {
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(Number(req.params.id)) as unknown as
    | SessionRow
    | undefined;
  if (!row) return res.status(404).json({ error: "Session not found" });
  res.json(toSessionDto(row, req.user!.role));
});

function ownSession(sessionId: number, userId: string): SessionRow | undefined {
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(sessionId) as unknown as SessionRow | undefined;
  return row && String(row.surgeon_id) === userId ? row : undefined;
}

api.post("/sessions/:id/start", requireAuth("surgeon"), (req, res) => {
  const row = ownSession(Number(req.params.id), req.user!.sub);
  if (!row) return res.status(404).json({ error: "Session not found" });
  db.prepare("UPDATE sessions SET status = 'live', started_at = datetime('now') WHERE id = ?").run(row.id);
  res.json({ ok: true });
});

api.post("/sessions/:id/end", requireAuth("surgeon"), (req, res) => {
  const row = ownSession(Number(req.params.id), req.user!.sub);
  if (!row) return res.status(404).json({ error: "Session not found" });
  db.prepare("UPDATE sessions SET status = 'ended', ended_at = datetime('now') WHERE id = ?").run(row.id);
  res.json({ ok: true });
});

api.post(
  "/sessions/:id/recording",
  requireAuth("surgeon"),
  express.raw({ type: ["video/*", "application/octet-stream"], limit: "1gb" }),
  (req, res) => {
    const row = ownSession(Number(req.params.id), req.user!.sub);
    if (!row) return res.status(404).json({ error: "Session not found" });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: "Empty recording" });
    const file = `${row.id}_${row.patient_name.replace(/\s+/g, "_")}.webm`;
    writeFileSync(resolve(recordingsDir, file), req.body);
    db.prepare("UPDATE sessions SET recording_file = ? WHERE id = ?").run(file, row.id);
    res.status(201).json({ recordingUrl: `/recordings/${file}` });
  },
);

api.post("/sessions/:id/share", requireAuth("surgeon", "moderator"), (req, res) => {
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(Number(req.params.id)) as unknown as
    | SessionRow
    | undefined;
  if (!row || !row.recording_file) return res.status(404).json({ error: "No recording to share" });
  const token = Buffer.from(`${row.id}:${row.patient_name}`).toString("base64url");
  res.json({ url: `/replay.html?share=${token}&patient=${encodeURIComponent(row.patient_name)}` });
});

api.get("/shared/:token", (req, res) => {
  const [id] = Buffer.from(req.params.token, "base64url").toString("utf8").split(":");
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(Number(id)) as unknown as SessionRow | undefined;
  if (!row || !row.recording_file) return res.status(404).json({ error: "Replay not found" });
  res.json(toSessionDto(row, "moderator"));
});

api.post("/sessions/:id/invites", requireAuth("surgeon", "moderator"), (req, res) => {
  const sessionId = Number(req.params.id);
  const exists = db.prepare("SELECT id FROM sessions WHERE id = ?").get(sessionId);
  if (!exists) return res.status(404).json({ error: "Session not found" });
  const next = db.prepare("SELECT COALESCE(MAX(id), 0) + 1 AS n FROM invites").get() as { n: number };
  const token = `INV-${1000 + next.n}`;
  const expiresAt = new Date(Date.now() + config.inviteTtlHours * 3600_000).toISOString();
  db.prepare("INSERT INTO invites (session_id, token, expires_at) VALUES (?, ?, ?)").run(sessionId, token, expiresAt);
  res.status(201).json({ token, expiresAt, url: `/watch.html?invite=${token}` });
});

api.post("/invites/redeem", (req, res) => {
  const token = String(req.body?.token ?? "");
  const name = String(req.body?.name ?? "").trim() || "Guest";
  const invite = db.prepare("SELECT * FROM invites WHERE token = ?").get(token) as
    | { id: number; session_id: number; expires_at: string }
    | undefined;
  if (!invite) return res.status(404).json({ error: "Unknown invite" });
  db.prepare("UPDATE invites SET uses = uses + 1 WHERE id = ?").run(invite.id);
  const claims = { sub: `guest-${invite.id}-${Date.now()}`, name, role: "viewer" as const, sessionId: invite.session_id };
  res.json({ token: signToken(claims), user: claims, sessionId: invite.session_id });
});
