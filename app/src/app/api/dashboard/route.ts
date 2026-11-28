import { NextRequest, NextResponse } from "next/server";
import { db, getEvent } from "@/lib/db";
import { isOrganizer } from "@/lib/auth";
import { activeAnnouncements } from "@/lib/organizer";
import { hasPhoto } from "@/lib/scan-photos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET_MS = 10 * 60 * 1000;

// Contract agreed with the dashboard session (see prompts/DASHBOARD_PROMPT.md).
export async function GET(req: NextRequest) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const d = db();
  const event = getEvent();

  const registered = (d.prepare("SELECT COUNT(*) n FROM attendee").get() as { n: number }).n;
  const checkedIn = (d.prepare("SELECT COUNT(*) n FROM check_in").get() as { n: number }).n;
  const openHelp = (d.prepare("SELECT COUNT(*) n FROM help_request WHERE status='open'").get() as { n: number }).n;
  const q = d
    .prepare("SELECT COUNT(*) total, SUM(outcome='answered') ok FROM interaction WHERE kind IN ('faq','schedule','directions','registration')")
    .get() as { total: number; ok: number | null };
  const answeredWithoutStaffPct = q.total ? Math.round(((q.ok || 0) / q.total) * 100) : 0;

  const times = d.prepare("SELECT created_at FROM check_in ORDER BY created_at").all() as { created_at: string }[];
  const buckets = new Map<number, number>();
  for (const t of times) {
    const b = Math.floor(new Date(t.created_at).getTime() / BUCKET_MS) * BUCKET_MS;
    buckets.set(b, (buckets.get(b) || 0) + 1);
  }
  const arrivals: { bucketStart: string; count: number }[] = [];
  if (buckets.size) {
    const first = Math.min(...buckets.keys());
    const last = Math.max(Math.max(...buckets.keys()), Math.floor(Date.now() / BUCKET_MS) * BUCKET_MS);
    const end = Math.min(last, first + 24 * 6 * BUCKET_MS);
    for (let b = first; b <= end; b += BUCKET_MS) arrivals.push({ bucketStart: new Date(b).toISOString(), count: buckets.get(b) || 0 });
  }

  const byPoint = d
    .prepare(
      "SELECT p.id pointId, p.name name, COUNT(c.id) count FROM reception_point p LEFT JOIN check_in c ON c.reception_point_id = p.id GROUP BY p.id ORDER BY p.rowid",
    )
    .all() as { pointId: string; name: string; count: number }[];

  const topTopics = d
    .prepare(
      "SELECT kind topic, COUNT(*) count FROM interaction WHERE kind IN ('schedule','directions','registration','faq','help') GROUP BY kind ORDER BY count DESC",
    )
    .all() as { topic: string; count: number }[];

  const openCases = d
    .prepare(
      "SELECT h.id, h.category, h.description, COALESCE(p.name, 'Unknown point') point, h.created_at createdAt FROM help_request h LEFT JOIN reception_point p ON p.id = h.reception_point_id WHERE h.status='open' ORDER BY h.created_at DESC",
    )
    .all();

  const kindMap: Record<string, string> = { checkin: "checkin", help: "help", directions: "direction", update: "update" };
  const outcomeMap: Record<string, string> = { answered: "ok", checked_in: "checked_in", needs_human: "needs_human", not_found: "not_found" };
  const feed = (
    d
      .prepare(
        "SELECT i.id, i.created_at at, COALESCE(p.name, '-') point, i.kind, i.text, i.outcome FROM interaction i LEFT JOIN reception_point p ON p.id = i.reception_point_id ORDER BY i.created_at DESC, i.id DESC LIMIT 20",
      )
      .all() as { id: number; at: string; point: string; kind: string; text: string; outcome: string }[]
  ).map((r) => ({ ...r, kind: kindMap[r.kind] || "question", outcome: outcomeMap[r.outcome] || "ok" }));

  // Full attendee list for the organizer (organizer-only route). No team data is collected, so team is null.
  const attendees = (
    d
      .prepare(
        `SELECT a.short_code code, a.name, c.created_at checkedInAt, p.name point,
           (SELECT s.ok FROM scan s WHERE s.attendee_id = a.id ORDER BY s.id DESC LIMIT 1) lastOk,
           (SELECT s.reason FROM scan s WHERE s.attendee_id = a.id ORDER BY s.id DESC LIMIT 1) lastReason
         FROM attendee a LEFT JOIN check_in c ON c.attendee_id = a.id LEFT JOIN reception_point p ON p.id = c.reception_point_id
         ORDER BY a.name`,
      )
      .all() as { code: string; name: string; checkedInAt: string | null; point: string | null; lastOk: number | null; lastReason: string | null }[]
  ).map((r) => ({
    code: r.code,
    name: r.name,
    team: null,
    status: r.checkedInAt ? "in" : r.lastOk === 0 ? "failed" : "not_yet",
    checkedInAt: r.checkedInAt,
    point: r.point,
    ...(r.checkedInAt || r.lastOk !== 0 ? {} : { failReason: r.lastReason || "Scan failed" }),
  }));

  // Last 6 scan attempts. imageUrl = camera photo kept in memory for 10 min (lib/scan-photos.ts), organizers only.
  const scans = (
    d
      .prepare(
        `SELECT s.id, s.created_at at, COALESCE(p.name, '-') point, s.ok, a.name, s.reason
         FROM scan s LEFT JOIN reception_point p ON p.id = s.reception_point_id LEFT JOIN attendee a ON a.id = s.attendee_id
         ORDER BY s.id DESC LIMIT 6`,
      )
      .all() as { id: number; at: string; point: string; ok: number; name: string | null; reason: string | null }[]
  ).map((r) => ({ ...r, ok: r.ok === 1, imageUrl: hasPhoto(r.id) ? `/api/scans/${r.id}/photo` : null }));

  const failedCheckins = (d.prepare("SELECT COUNT(*) n FROM scan WHERE ok = 0").get() as { n: number }).n;

  return NextResponse.json({
    event: { name: event.name, startsAt: event.starts_at, endsAt: event.ends_at },
    totals: { registered, checkedIn, openHelp, answeredWithoutStaffPct, failedCheckins },
    attendees,
    scans,
    arrivals,
    byPoint,
    topTopics,
    openCases,
    feed,
    announcements: activeAnnouncements(null),
  });
}
