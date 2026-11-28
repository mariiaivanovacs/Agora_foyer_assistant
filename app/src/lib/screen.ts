import { db, getEvent, nowIso } from "./db";
import type { CheckInOutcome } from "./tools";
import { activeAnnouncements } from "./organizer";

// What the reception device (ESP-Mosaico or the browser stand-in) should show.
export type Screen = {
  state: "idle" | "checked_in" | "already" | "not_found";
  title: string;
  subtitle: string;
  color: string; // hex, brand status colours
  sound: "none" | "ok" | "warn";
  checkedIn: number;
  registered: number;
  announcement: string | null;
  at: string;
  // Last voice answer at this point (question + reply), shown for REPLY_MS. Extra field, not a state,
  // so clients that only know the check-in states keep working.
  reply?: Reply | null;
};

export type Reply = { question: string; text: string; at: string };

const SHOW_RESULT_MS = 6000;
const REPLY_MS = 15000;
const REPLY_MAX = 240; // fits the 480×480 screen

declare global {
  var __foyerReplies: Map<string, Reply> | undefined;
}
const replies = (globalThis.__foyerReplies ??= new Map<string, Reply>());

function clip(s: string, n: number): string {
  const t = s.replace(/\s+\n/g, "\n").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
}

/** Called for every voice answer (see voice-log.ts). */
export function setReply(pointId: string, question: string, text: string) {
  if (!text.trim()) return;
  replies.set(pointId, { question: clip(question, 90), text: clip(text, REPLY_MAX), at: nowIso() });
}

function replyFor(pointId?: string | null): Reply | null {
  const r = pointId ? replies.get(pointId) : undefined;
  return r && Date.now() - new Date(r.at).getTime() < REPLY_MS ? r : null;
}

function announcementFor(pointId?: string | null): string | null {
  return activeAnnouncements(pointId ?? null)[0]?.text ?? null;
}

function counts() {
  const r = db().prepare("SELECT (SELECT COUNT(*) FROM attendee) AS reg, (SELECT COUNT(*) FROM check_in) AS ci").get() as {
    reg: number;
    ci: number;
  };
  return { registered: r.reg, checkedIn: r.ci };
}

export function idleScreen(pointId?: string | null): Screen {
  return {
    state: "idle",
    title: "Show your QR code",
    subtitle: getEvent().name,
    color: "#2443D6",
    sound: "none",
    ...counts(),
    announcement: announcementFor(pointId),
    at: nowIso(),
  };
}

export function screenFor(outcome: CheckInOutcome, pointId?: string | null): Screen {
  const c = { ...counts(), announcement: announcementFor(pointId) };
  if (outcome.status === "checked_in")
    return { state: "checked_in", title: `Welcome, ${outcome.firstName}!`, subtitle: `Checked in ${outcome.at}`, color: "#1F8A5B", sound: "ok", ...c, at: nowIso() };
  if (outcome.status === "already")
    return { state: "already", title: `Hi again, ${outcome.firstName}`, subtitle: `Already checked in at ${outcome.at}`, color: "#1F8A5B", sound: "ok", ...c, at: nowIso() };
  return { state: "not_found", title: "QR not recognised", subtitle: "Ask Foyer or see staff", color: "#B7791F", sound: "warn", ...c, at: nowIso() };
}

export function setScreen(pointId: string, s: Screen) {
  db()
    .prepare("INSERT INTO device_screen (reception_point_id, payload, updated_at) VALUES (?,?,?) ON CONFLICT(reception_point_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at")
    .run(pointId, JSON.stringify(s), s.at);
}

export function currentScreen(pointId: string): Screen {
  const row = db().prepare("SELECT payload, updated_at FROM device_screen WHERE reception_point_id = ?").get(pointId) as
    | { payload: string; updated_at: string }
    | undefined;
  if (row && Date.now() - new Date(row.updated_at).getTime() < SHOW_RESULT_MS) {
    return { ...(JSON.parse(row.payload) as Screen), ...counts(), announcement: announcementFor(pointId), reply: replyFor(pointId) };
  }
  return { ...idleScreen(pointId), reply: replyFor(pointId) };
}
