import { db, EVENT_ID, logInteraction, nowIso, pointExists } from "./db";

// Organizer chat: staff type plain words, Foyer changes event data or posts announcements.
// The server does every change and reports exactly what changed (old -> new).
// If it can't tell which item is meant, it asks instead of guessing.

export type OrgReply = { text: string; changed: boolean; mode: "llm" | "rules" };

const TZ = "Asia/Kuala_Lumpur";
const fmt = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

// ---------- Announcements ----------

export type Announcement = { id: number; text: string; point: string | null; createdAt: string; expiresAt: string };

export function activeAnnouncements(pointId?: string | null): Announcement[] {
  const now = nowIso();
  return (
    db()
      .prepare(
        "SELECT id, text, reception_point_id point, created_at createdAt, expires_at expiresAt FROM announcement WHERE event_id = ? AND ended_at IS NULL AND expires_at > ? AND (reception_point_id IS NULL OR ? IS NULL OR reception_point_id = ?) ORDER BY created_at DESC",
      )
      .all(EVENT_ID, now, pointId ?? null, pointId ?? null) as Announcement[]
  );
}

export function postAnnouncement(text: string, pointId: string | null, minutes = 30) {
  const point = pointExists(pointId) ? pointId : null;
  const mins = Math.min(Math.max(Math.round(minutes) || 30, 1), 12 * 60);
  const created = nowIso();
  const expires = new Date(Date.now() + mins * 60_000).toISOString();
  const info = db()
    .prepare("INSERT INTO announcement (event_id, reception_point_id, text, created_at, expires_at) VALUES (?,?,?,?,?)")
    .run(EVENT_ID, point, text.slice(0, 280), created, expires);
  logInteraction(point, "update", `Announcement: ${text}`, "ok");
  return { id: Number(info.lastInsertRowid), point, until: fmt(expires) };
}

export function endAnnouncements(id?: number): number {
  const r = id
    ? db().prepare("UPDATE announcement SET ended_at = ? WHERE id = ? AND ended_at IS NULL").run(nowIso(), id)
    : db().prepare("UPDATE announcement SET ended_at = ? WHERE ended_at IS NULL AND expires_at > ?").run(nowIso(), nowIso());
  if (r.changes) logInteraction(null, "update", `Ended ${r.changes} announcement(s)`, "ok");
  return r.changes;
}

// ---------- Schedule and info ----------

type Item = { id: number; title: string; place: string; starts_at: string; ends_at: string };

const CMD_WORDS = new Set([
  "the", "and", "is", "are", "was", "now", "moved", "move", "moving", "to", "at", "in", "on", "from", "starts", "start",
  "starting", "begins", "begin", "will", "be", "has", "been", "delayed", "pushed", "postponed", "rescheduled", "reschedule",
  "changed", "change", "new", "time", "room", "please", "today", "pm", "am", "until", "by", "minutes", "min", "hour",
]);

function scoreItem(text: string, title: string): number {
  const t = title.toLowerCase();
  let s = 0;
  for (const w of text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)) {
    if (w.length < 3 || CMD_WORDS.has(w) || /^\d/.test(w)) continue;
    if (t.includes(w)) s += w.length > 4 ? 2 : 1;
  }
  return s;
}

function allItems(): Item[] {
  return db().prepare("SELECT id, title, place, starts_at, ends_at FROM schedule_item WHERE event_id = ? ORDER BY starts_at").all(EVENT_ID) as Item[];
}

export function findItem(text: string): { item?: Item; candidates: Item[] } {
  const ranked = allItems()
    .map((i) => ({ i, s: scoreItem(text, i.title) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) return { candidates: [] };
  if (ranked.length > 1 && ranked[0].s === ranked[1].s) return { candidates: ranked.filter((x) => x.s === ranked[0].s).map((x) => x.i) };
  return { item: ranked[0].i, candidates: [ranked[0].i] };
}

// "13:00", "13.30", "1pm", "1:30 pm" -> {h, m}
export function parseTime(text: string): { h: number; m: number } | null {
  const m = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i) || text.match(/\b(\d{1,2})[:.](\d{2})\b/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const ap = (m[3] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return { h, m: min };
}

function todayAt(h: number, m: number, likeIso: string): string {
  // Same KL calendar day as the existing item.
  const base = new Date(new Date(likeIso).getTime() + 8 * 3600_000);
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h - 8, m)).toISOString();
}

export function moveItem(item: Item, h: number, m: number) {
  const start = todayAt(h, m, item.starts_at);
  const dur = new Date(item.ends_at).getTime() - new Date(item.starts_at).getTime();
  const end = new Date(new Date(start).getTime() + dur).toISOString();
  db().prepare("UPDATE schedule_item SET starts_at = ?, ends_at = ? WHERE id = ?").run(start, end, item.id);
  const msg = `${item.title}: ${fmt(item.starts_at)} → ${fmt(start)}`;
  logInteraction(null, "update", `Schedule changed. ${msg}`, "ok");
  return msg;
}

export function changePlace(item: Item, place: string) {
  db().prepare("UPDATE schedule_item SET place = ? WHERE id = ?").run(place, item.id);
  const msg = `${item.title}: ${item.place} → ${place}`;
  logInteraction(null, "update", `Place changed. ${msg}`, "ok");
  return msg;
}

export function addInfo(title: string, body: string) {
  const keywords = Array.from(new Set(`${title} ${body}`.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 3))).join(", ");
  db().prepare("INSERT INTO knowledge (event_id, kind, title, body, keywords) VALUES (?, 'faq', ?, ?, ?)").run(EVENT_ID, title, body, keywords);
  logInteraction(null, "update", `Info added: ${title}`, "ok");
}

// After a schedule change, warn if a live announcement still mentions the old time/place,
// so kiosks never show a banner that contradicts the assistant's answer.
function staleWarning(oldBits: string[]): string {
  const bits = oldBits.map((b) => b.toLowerCase().replace(/\(.*?\)/g, "").trim()).filter((b) => b.length > 2);
  const stale = activeAnnouncements(null).filter((a) => bits.some((b) => a.text.toLowerCase().includes(b)));
  if (!stale.length) return "";
  return `\nHeads up: live announcement ${stale.map((a) => `#${a.id} “${a.text}”`).join(", ")} still says the old ${bits.length ? "details" : "info"}. Say "end announcement ${stale[0].id}" and post a new one.`;
}

function pointFrom(t: string): string | null {
  if (/only (at|on|for) (the )?(level ?2|level two)/.test(t) || /(at|for) (the )?(level ?2|level two) (kiosk|desk|point)\s*$/.test(t)) return "level2";
  if (/only (at|for) (the )?(main )?entrance/.test(t)) return "entrance";
  return null;
}

function minutesFrom(t: string): number | undefined {
  const m = t.match(/for (\d{1,3})\s*(min|mins|minutes|m)\b/) || t.match(/for (\d{1,2})\s*(h|hour|hours)\b/);
  if (!m) return undefined;
  return /^h/.test(m[2]) ? Number(m[1]) * 60 : Number(m[1]);
}

const HELP_TEXT =
  'I can:\n• post an announcement: "Announce: judging starts in 10 minutes in Hall A"\n• move a session: "Lunch is moved to 13:00"\n• change a room: "Judging is now in Room 204"\n• add info: "Add info: Parking - parking is free after 18:00"\n• "list announcements" or "end announcements"';

function cleanAnnouncement(raw: string): string {
  let s = raw.replace(/^\s*(announce(ment)?|broadcast|tell everyone|post)\s*[:\-–]?\s*/i, "");
  // Strip targeting/duration phrases only where they are instructions, not content:
  // "only at level 2" anywhere, "for 15 min" at the end, "at level 2" only at the very end.
  s = s.replace(/[,.]?\s*only (at|on|for) (the )?(main )?(level ?2|level two|entrance)\b/i, "");
  s = s.replace(/[,.]?\s*for \d{1,3}\s*(min|mins|minutes|m|h|hour|hours)\b\.?\s*$/i, "");
  s = s.replace(/[,.]?\s*(at|for) (the )?(level ?2|level two) (kiosk|desk|point)\s*$/i, "");
  s = s.trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function rulesOrganizer(text: string): OrgReply {
  const t = text.toLowerCase().trim();
  const R = (s: string, changed = false): OrgReply => ({ text: s, changed, mode: "rules" });

  if (/^(help|\?|what can you do)/.test(t)) return R(HELP_TEXT);

  if (/(list|show|what are).*(announcement|announced)/.test(t) || /^announcements\??$/.test(t)) {
    const a = activeAnnouncements(null);
    if (!a.length) return R("No announcements are live right now.");
    return R(a.map((x) => `#${x.id} “${x.text}” (${x.point ?? "all points"}, until ${fmt(x.expiresAt)})`).join("\n"));
  }

  if (/(end|stop|clear|remove|cancel).*(announcement|banner)/.test(t)) {
    const id = Number(t.match(/(?:#|announcement\s+)(\d+)/)?.[1]) || undefined;
    const n = endAnnouncements(id);
    return R(n ? `Ended ${n} announcement${n > 1 ? "s" : ""}. Kiosks are clear.` : "There was no live announcement to end.", n > 0);
  }

  if (/^(announce(ment)?|broadcast|tell everyone|post)\b/.test(t)) {
    const body = cleanAnnouncement(text);
    if (body.length < 3) return R('What should I announce? For example: "Announce: judging starts in 10 minutes in Hall A".');
    const point = pointFrom(t);
    const r = postAnnouncement(body, point, minutesFrom(t));
    return R(`Live now on ${r.point === "level2" ? "the Level 2 kiosk" : r.point === "entrance" ? "the entrance kiosk" : "all kiosks and the device screen"} until ${r.until}:\n“${body}”`, true);
  }

  if (/^(add|new) (info|faq|fact|note)\b/.test(t)) {
    const rest = text.replace(/^\s*(add|new) (info|faq|fact|note)\s*[:\-–]?\s*/i, "").trim();
    if (rest.length < 5) return R('Tell me the info, like: "Add info: Parking - parking is free after 18:00".');
    const [title, ...body] = rest.split(/\s+[-–:]\s+/);
    const b = body.join(" - ") || rest;
    const ttl = body.length ? title : rest.split(/\s+/).slice(0, 3).join(" ");
    addInfo(ttl, b);
    return R(`Added. Attendees asking about “${ttl}” will now hear:\n“${b}”`, true);
  }

  const time = parseTime(text);
  const isMove = /(moved?|moving|now at|starts? at|start(ing)? at|begins? at|delayed|pushed|postponed|reschedul|changed? to)/.test(t);
  const placeMatch = text.match(/\b(?:now in|moved to|moving to|will be in|is in|change(?:d)? to)\s+((?:room|hall|the)\s+[\w() -]+|[A-Z][\w() -]+)$/i);

  if ((isMove && time) || (placeMatch && !time)) {
    const { item, candidates } = findItem(text);
    if (!item) {
      if (candidates.length > 1) return R(`Which one do you mean: ${candidates.map((c) => c.title).join(" or ")}? I didn't change anything.`);
      return R(`I couldn't find that session in the schedule, so I didn't change anything. Sessions: ${allItems().map((i) => i.title).join(", ")}.`);
    }
    if (time) {
      const oldTime = fmt(item.starts_at);
      return R(`Updated the schedule:\n${moveItem(item, time.h, time.m)}\nAttendees asking now get the new time.${staleWarning([oldTime])}`, true);
    }
    const place = placeMatch![1].trim().replace(/[.!]+$/, "");
    const oldPlace = item.place;
    return R(`Updated the room:\n${changePlace(item, place)}\nAttendees asking now get the new room.${staleWarning([oldPlace, oldPlace.split(" (")[0]])}`, true);
  }

  return R(`I'm not sure what to change, so I didn't change anything.\n${HELP_TEXT}`);
}

// ---------- LLM mode (same actions as tools) ----------

const ORG_TOOLS = [
  { type: "function", function: { name: "post_announcement", description: "Show an announcement on kiosks and the device screen.", parameters: { type: "object", properties: { text: { type: "string" }, point: { type: "string", enum: ["all", "entrance", "level2"] }, minutes: { type: "number" } }, required: ["text"] } } },
  { type: "function", function: { name: "end_announcements", description: "End one (id) or all live announcements.", parameters: { type: "object", properties: { id: { type: "number" } } } } },
  { type: "function", function: { name: "list_announcements", description: "List live announcements.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "list_schedule", description: "List schedule items with ids, times and rooms.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "move_session", description: "Change the start time of a schedule item (keeps duration).", parameters: { type: "object", properties: { item_id: { type: "number" }, time: { type: "string", description: "HH:MM 24h" } }, required: ["item_id", "time"] } } },
  { type: "function", function: { name: "change_room", description: "Change the room/place of a schedule item.", parameters: { type: "object", properties: { item_id: { type: "number" }, place: { type: "string" } }, required: ["item_id", "place"] } } },
  { type: "function", function: { name: "add_info", description: "Add a FAQ/info entry attendees can ask about.", parameters: { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["title", "body"] } } },
];

function runOrgTool(name: string, a: Record<string, unknown>): Record<string, unknown> {
  const item = () => allItems().find((i) => i.id === Number(a.item_id));
  switch (name) {
    case "post_announcement": {
      const p = a.point === "entrance" || a.point === "level2" ? (a.point as string) : null;
      return { ok: true, ...postAnnouncement(String(a.text || ""), p, Number(a.minutes) || 30) };
    }
    case "end_announcements":
      return { ended: endAnnouncements(Number(a.id) || undefined) };
    case "list_announcements":
      return { live: activeAnnouncements(null) };
    case "list_schedule":
      return { items: allItems().map((i) => ({ id: i.id, title: i.title, place: i.place, starts: fmt(i.starts_at), ends: fmt(i.ends_at) })) };
    case "move_session": {
      const i = item();
      const tm = parseTime(String(a.time || ""));
      if (!i || !tm) return { ok: false, note: "unknown item or time" };
      return { ok: true, change: moveItem(i, tm.h, tm.m) };
    }
    case "change_room": {
      const i = item();
      if (!i || !a.place) return { ok: false, note: "unknown item" };
      return { ok: true, change: changePlace(i, String(a.place)) };
    }
    case "add_info":
      addInfo(String(a.title || "Info"), String(a.body || ""));
      return { ok: true };
    default:
      return { error: "unknown tool" };
  }
}

type Msg = { role: string; content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };

async function llmOrganizer(history: Msg[]): Promise<OrgReply> {
  const url = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "") + "/chat/completions";
  const sys = `You help event organizers update a live event. Use tools for every change; never claim a change you didn't make.
If it's unclear which session is meant, call list_schedule and ask which one; don't guess. After changes, reply in 1-3 short lines saying exactly what changed (old → new). Times are Kuala Lumpur, 24h.`;
  const msgs: Msg[] = [{ role: "system", content: sys }, ...history];
  let changed = false;
  for (let round = 0; round < 5; round++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
      body: JSON.stringify({ model: process.env.LLM_MODEL || "gpt-4o-mini", messages: msgs, tools: ORG_TOOLS, temperature: 0.2, max_tokens: 300 }),
    });
    if (!res.ok) throw new Error(`LLM ${res.status}`);
    const msg = (await res.json()).choices[0].message as Msg;
    if (!msg.tool_calls?.length) return { text: (msg.content || "").trim(), changed, mode: "llm" };
    msgs.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
    for (const c of msg.tool_calls) {
      let a: Record<string, unknown> = {};
      try { a = JSON.parse(c.function.arguments || "{}"); } catch {}
      const r = runOrgTool(c.function.name, a);
      if (!/^list_/.test(c.function.name) && r.ok !== false) changed = true;
      msgs.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(r) });
    }
  }
  return { text: "Done.", changed, mode: "llm" };
}

export async function organizerAnswer(history: Msg[]): Promise<OrgReply> {
  const last = [...history].reverse().find((m) => m.role === "user")?.content || "";
  if (process.env.LLM_API_KEY) {
    try {
      return await llmOrganizer(history);
    } catch (e) {
      console.error("[organizer] LLM failed, using rules:", (e as Error).message);
    }
  }
  return rulesOrganizer(last);
}
