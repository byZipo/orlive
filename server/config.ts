import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "..");

type IceServer = { urls: string; username?: string; credential?: string };

export interface Config {
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  dbFile: string;
  recordingsDir: string;
  inviteTtlHours: number;
  turn: { enabled: boolean; credentialsUrl: string; fallbackIceServers: IceServer[] };
}

function loadDotEnv() {
  const file = resolve(ROOT, ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

loadDotEnv();

export const config: Config = JSON.parse(readFileSync(resolve(ROOT, "config/default.json"), "utf8"));

if (process.env.PORT) config.port = Number(process.env.PORT);
