import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.ts";
import { config, ROOT } from "./config.ts";

const file = resolve(ROOT, config.dbFile);
mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('surgeon', 'moderator')),
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surgeon_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    started_at TEXT,
    ended_at TEXT,
    recording_file TEXT
  );

  CREATE TABLE IF NOT EXISTS invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    token TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL,
    uses INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    author TEXT NOT NULL,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const userCount = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
if (userCount.n === 0) {
  const insert = db.prepare(
    "INSERT INTO users (username, display_name, role, password_hash) VALUES (?, ?, ?, ?)",
  );
  insert.run("dr.martin", "Dr. Claire Martin", "surgeon", hashPassword("orlive"));
  insert.run("dr.okafor", "Dr. Samuel Okafor", "surgeon", hashPassword("orlive"));
  insert.run("mod.bernard", "Julie Bernard (OR coordinator)", "moderator", hashPassword("orlive"));

  db.prepare(
    "INSERT INTO sessions (surgeon_id, title, patient_name, status, started_at, ended_at) VALUES (1, ?, ?, 'ended', datetime('now','-2 days'), datetime('now','-2 days','+95 minutes'))",
  ).run("Laparoscopic cholecystectomy - teaching case", "Jean Dupont");
}
