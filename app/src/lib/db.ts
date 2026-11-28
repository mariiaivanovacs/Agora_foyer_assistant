import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { seedDemo } from "./seed";

const DB_PATH = process.env.FOYER_DB_PATH || path.join(process.cwd(), "data", "foyer.db");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS event (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  organizer_contact TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS attendee (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  ticket_token TEXT NOT NULL UNIQUE,
  short_code TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS reception_point (
  id TEXT PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS check_in (
  id INTEGER PRIMARY KEY,
  attendee_id INTEGER NOT NULL UNIQUE REFERENCES attendee(id),
  reception_point_id TEXT REFERENCES reception_point(id),
  method TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS place (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  directions TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS schedule_item (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  title TEXT NOT NULL,
  place TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS interaction (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL,
  reception_point_id TEXT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS help_request (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL,
  reception_point_id TEXT,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS announcement (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL,
  reception_point_id TEXT,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE TABLE IF NOT EXISTS scan (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL,
  reception_point_id TEXT,
  attendee_id INTEGER,
  method TEXT NOT NULL,
  ok INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS device_screen (
  reception_point_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

declare global {
  var __foyerDb: Database.Database | undefined;
}

let schemaChecked = false;

export function db(): Database.Database {
  if (globalThis.__foyerDb && !schemaChecked) {
    // Dev hot-reload keeps the old connection: make sure new tables exist.
    globalThis.__foyerDb.exec(SCHEMA);
    schemaChecked = true;
  }
  if (!globalThis.__foyerDb) {
    schemaChecked = true;
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const d = new Database(DB_PATH);
    d.pragma("journal_mode = WAL");
    d.pragma("foreign_keys = ON");
    d.exec(SCHEMA);
    const count = d.prepare("SELECT COUNT(*) AS n FROM event").get() as { n: number };
    if (count.n === 0) seedDemo(d);
    globalThis.__foyerDb = d;
  }
  return globalThis.__foyerDb;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export const EVENT_ID = 1;

export type EventRow = {
  id: number;
  name: string;
  description: string;
  starts_at: string;
  ends_at: string;
  organizer_contact: string;
};

export function getEvent(): EventRow {
  return db().prepare("SELECT * FROM event WHERE id = ?").get(EVENT_ID) as EventRow;
}

export function logInteraction(pointId: string | null, kind: string, text: string, outcome: string) {
  db()
    .prepare(
      "INSERT INTO interaction (event_id, reception_point_id, kind, text, outcome, created_at) VALUES (?,?,?,?,?,?)",
    )
    .run(EVENT_ID, pointId, kind, text.slice(0, 500), outcome, nowIso());
}

export function pointExists(pointId: string | null | undefined): pointId is string {
  if (!pointId) return false;
  return !!db().prepare("SELECT 1 FROM reception_point WHERE id = ?").get(pointId);
}
