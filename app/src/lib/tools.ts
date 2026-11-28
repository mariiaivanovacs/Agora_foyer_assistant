import { db, EVENT_ID, getEvent, logInteraction, nowIso, pointExists } from "./db";

// Every action the assistant can take. The model only picks a tool and arguments.
// These functions decide what is true. Nothing here trusts the model.

type ToolResult = Record<string, unknown>;

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}
const STOP = new Set([
  "the", "and", "for", "where", "what", "when", "how", "can", "you", "tell", "about", "this", "that",
  "with", "there", "does", "doing", "are", "please", "find", "get", "need", "want", "time", "today",
  "event", "foyer", "hello", "start", "starts", "begin", "begins", "end", "ends", "happening", "open", "opens", "who", "which", "have", "any", "some", "is", "my", "me", "our",
]);

function score(query: string, haystack: string): number {
  const q = words(query);
  const h = haystack.toLowerCase();
  let s = 0;
  for (const w of q) if (h.includes(w)) s += w.length > 4 ? 2 : 1;
  return s;
}

export function searchEventInfo(query: string): ToolResult {
  const rows = db()
    .prepare("SELECT kind, title, body, keywords FROM knowledge WHERE event_id = ?")
    .all(EVENT_ID) as { kind: string; title: string; body: string; keywords: string }[];
  const ranked = rows
    .map((r) => ({ r, s: score(query, `${r.title} ${r.keywords} ${r.body}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 2);
  if (!ranked.length) return { found: false, note: "Nothing stored about this. Say you don't know and offer help." };
  return { found: true, verified: true, entries: ranked.map(({ r }) => ({ title: r.title, answer: r.body })) };
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" });
}

export function getSchedule(query: string): ToolResult {
  const rows = db()
    .prepare("SELECT title, place, starts_at, ends_at FROM schedule_item WHERE event_id = ? ORDER BY starts_at")
    .all(EVENT_ID) as { title: string; place: string; starts_at: string; ends_at: string }[];
  const now = new Date().toISOString();
  const q = (query || "").toLowerCase();
  const items = rows.map((r) => ({
    title: r.title,
    place: r.place,
    starts: fmtTime(r.starts_at),
    ends: fmtTime(r.ends_at),
    status: r.ends_at < now ? "finished" : r.starts_at <= now ? "happening now" : "upcoming",
  }));
  let picked = rows
    .map((r, i) => ({ i, s: score(q, `${r.title} ${r.place}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => items[x.i]);
  if (!picked.length && /(next|now|later|after|upcoming|coming)/.test(q)) {
    picked = items.filter((x) => x.status !== "finished").slice(0, 2);
  }
  if (!picked.length && /(schedule|agenda|programme|program|plan|all)/.test(q)) picked = items;
  if (!picked.length) return { found: false, note: "No matching session in the schedule. Say so; don't guess a time." };
  return {
    found: true,
    verified: true,
    timezone: "Kuala Lumpur",
    current_time: fmtTime(now),
    sessions: picked.slice(0, 4),
  };
}

export function getDirections(place: string): ToolResult {
  // A session name ("judging", "lunch") goes to wherever the schedule says it is NOW,
  // so room changes from the organizer chat win over static place aliases.
  const items = db()
    .prepare("SELECT title, place FROM schedule_item WHERE event_id = ?")
    .all(EVENT_ID) as { title: string; place: string }[];
  const best = items
    .map((i) => ({ i, s: score(place || "", i.title) }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)[0];
  if (best) {
    const routed = routeTo(best.i.place);
    if (routed.found) return { ...routed, session: best.i.title, place: routed.place };
  }
  return routeTo(place);
}

function routeTo(place: string): ToolResult & { place?: string } {
  const rows = db()
    .prepare("SELECT name, aliases, directions FROM place WHERE event_id = ?")
    .all(EVENT_ID) as { name: string; aliases: string; directions: string }[];
  const q = (place || "").toLowerCase();
  const ranked = rows
    .map((r) => {
      let s = score(q, `${r.name} ${r.aliases}`);
      for (const a of r.aliases.split(",")) if (a.trim() && q.includes(a.trim())) s += 5;
      return { r, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) {
    return { found: false, note: "No stored route to this place. Say you don't know the way and offer to get an organizer." };
  }
  const r = ranked[0].r;
  return { found: true, verified: true, place: r.name, steps: r.directions.split("\n") };
}

type AttendeeRow = { id: number; name: string; short_code: string; ticket_token: string };

function findAttendee(nameOrCode: string): AttendeeRow | null {
  const q = (nameOrCode || "").trim();
  if (!q) return null;
  const code = q.toUpperCase().replace(/\s+/g, "").replace(/^FY(\d)/, "FY-$1");
  const byCode = db().prepare("SELECT * FROM attendee WHERE short_code = ? OR ticket_token = ?").get(code, q) as
    | AttendeeRow
    | undefined;
  if (byCode) return byCode;
  // Exact full-name match only (case-insensitive). No fuzzy matching: we never guess who someone is.
  const byName = db().prepare("SELECT * FROM attendee WHERE lower(name) = lower(?)").all(q) as AttendeeRow[];
  return byName.length === 1 ? byName[0] : null;
}

function firstName(n: string) {
  return n.split(" ")[0];
}

export function verifyAttendee(nameOrCode: string): ToolResult {
  const a = findAttendee(nameOrCode);
  if (!a) {
    return {
      registered: false,
      note: "No exact match by full name or registration code. Don't say they are not registered for sure; offer to open a help request so staff can check.",
    };
  }
  const ci = db().prepare("SELECT created_at FROM check_in WHERE attendee_id = ?").get(a.id) as
    | { created_at: string }
    | undefined;
  return {
    registered: true,
    verified: true,
    first_name: firstName(a.name),
    checked_in: !!ci,
    checked_in_at: ci ? fmtTime(ci.created_at) : null,
  };
}

export type CheckInOutcome =
  | { status: "checked_in"; firstName: string; at: string }
  | { status: "already"; firstName: string; at: string }
  | { status: "not_found" };

function logScan(point: string | null, attendeeId: number | null, method: string, ok: boolean, reason: string | null) {
  db()
    .prepare("INSERT INTO scan (event_id, reception_point_id, attendee_id, method, ok, reason, created_at) VALUES (?,?,?,?,?,?,?)")
    .run(EVENT_ID, point, attendeeId, method, ok ? 1 : 0, reason, nowIso());
}

export function checkInByToken(tokenOrCode: string, pointId: string | null, method: "qr" | "voice" | "staff"): CheckInOutcome {
  const a = findAttendee(tokenOrCode);
  const point = pointExists(pointId) ? pointId : null;
  if (!a) {
    logScan(point, null, method, false, method === "qr" ? "QR not recognised" : "Code not recognised");
    logInteraction(point, "checkin", method === "qr" ? "QR not recognised" : `Check-in attempt: ${tokenOrCode}`, "not_found");
    return { status: "not_found" };
  }
  const existing = db().prepare("SELECT created_at FROM check_in WHERE attendee_id = ?").get(a.id) as
    | { created_at: string }
    | undefined;
  if (existing) {
    logScan(point, a.id, method, true, "Already checked in");
    return { status: "already", firstName: firstName(a.name), at: fmtTime(existing.created_at) };
  }
  const at = nowIso();
  db()
    .prepare("INSERT INTO check_in (attendee_id, reception_point_id, method, created_at) VALUES (?,?,?,?)")
    .run(a.id, point, method, at);
  logInteraction(point, "checkin", `${method.toUpperCase()} check-in`, "checked_in");
  logScan(point, a.id, method, true, null);
  return { status: "checked_in", firstName: firstName(a.name), at: fmtTime(at) };
}

export function checkIn(code: string, pointId: string | null): ToolResult {
  const r = checkInByToken(code, pointId, "voice");
  if (r.status === "not_found") return { ok: false, note: "Code not recognised. Offer a help request." };
  if (r.status === "already") return { ok: true, already: true, first_name: r.firstName, checked_in_at: r.at };
  return { ok: true, verified: true, first_name: r.firstName, checked_in_at: r.at };
}

const CATEGORIES = ["registration", "access", "lost_item", "accessibility", "other"];

export function createHelpRequest(category: string, description: string, pointId: string | null): ToolResult {
  const cat = CATEGORIES.includes(category) ? category : "other";
  const point = pointExists(pointId) ? pointId : null;
  const info = db()
    .prepare(
      "INSERT INTO help_request (event_id, reception_point_id, category, description, status, created_at) VALUES (?,?,?,?, 'open', ?)",
    )
    .run(EVENT_ID, point, cat, (description || "Needs help").slice(0, 400), nowIso());
  logInteraction(point, "help", description || cat, "needs_human");
  return {
    ok: true,
    request_id: Number(info.lastInsertRowid),
    tell_attendee: "A staff member has been notified. Please wait at this reception point, or go to the help desk at the main entrance.",
  };
}

export function getOrganizerContact(): ToolResult {
  return { verified: true, contact: getEvent().organizer_contact };
}

// OpenAI-format tool definitions.
export const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "search_event_info",
      description: "Search the event FAQ, rules and facilities (Wi-Fi, teams, submission, parking, charging, prizes...).",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_schedule",
      description: "Look up sessions and times. Use a topic ('lunch', 'judging') or 'next' for what's coming up.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_directions",
      description: "Get stored walking directions to a room or service.",
      parameters: { type: "object", properties: { place: { type: "string" } }, required: ["place"] },
    },
  },
  {
    type: "function",
    function: {
      name: "verify_attendee",
      description: "Check if a person is registered, by full name or registration code (like FY-1001).",
      parameters: { type: "object", properties: { name_or_code: { type: "string" } }, required: ["name_or_code"] },
    },
  },
  {
    type: "function",
    function: {
      name: "check_in",
      description: "Check an attendee in by their registration code (like FY-1001). Only when they ask to check in.",
      parameters: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
    },
  },
  {
    type: "function",
    function: {
      name: "create_help_request",
      description: "Open a request for a human organizer. Use when registration can't be found, access issues, lost items, or anything you can't answer.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", enum: CATEGORIES },
          description: { type: "string" },
        },
        required: ["category", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_organizer_contact",
      description: "How to reach the organizers.",
      parameters: { type: "object", properties: {} },
    },
  },
] as const;

export function runTool(name: string, args: Record<string, unknown>, pointId: string | null): ToolResult {
  const s = (k: string) => (typeof args[k] === "string" ? (args[k] as string) : "");
  switch (name) {
    case "search_event_info":
      return searchEventInfo(s("query"));
    case "get_schedule":
      return getSchedule(s("query"));
    case "get_directions":
      return getDirections(s("place"));
    case "verify_attendee":
      return verifyAttendee(s("name_or_code"));
    case "check_in":
      return checkIn(s("code"), pointId);
    case "create_help_request":
      return createHelpRequest(s("category"), s("description"), pointId);
    case "get_organizer_contact":
      return getOrganizerContact();
    default:
      return { error: `unknown tool ${name}` };
  }
}

export const TOOL_TOPIC: Record<string, string> = {
  search_event_info: "faq",
  get_schedule: "schedule",
  get_directions: "directions",
  verify_attendee: "registration",
  check_in: "registration",
  create_help_request: "help",
  get_organizer_contact: "faq",
};

// FAQ entries whose keyword phrase literally appears in the text (stricter than search).
// Used to answer the extra half of a two-part question. `exclude` drops words already
// explained by a matched place (e.g. "hardware" in "hardware lab").
export function faqByKeyword(text: string, exclude: string[] = []): { title: string; answer: string }[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ")} `;
  const ex = new Set(exclude.map((w) => w.toLowerCase()));
  const rows = db().prepare("SELECT title, body, keywords FROM knowledge WHERE event_id = ?").all(EVENT_ID) as {
    title: string;
    body: string;
    keywords: string;
  }[];
  // Rank by where the keyword appears: the extra question usually comes last
  // ("...where is judging? also is parking free?"), while earlier words are context ("my team is lost").
  return rows
    .map((r) => {
      const pos = r.keywords
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length > 3 && !ex.has(k))
        .map((k) => t.lastIndexOf(` ${k}`))
        .reduce((a, b) => Math.max(a, b), -1);
      return { r, pos };
    })
    .filter((x) => x.pos >= 0)
    .sort((a, b) => b.pos - a.pos)
    .map(({ r }) => ({ title: r.title, answer: r.body }));
}
