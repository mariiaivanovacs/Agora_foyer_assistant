import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Badge list for the organizer badge page. No tokens here: the QR image comes from /api/badge/:code.
export async function GET(req: NextRequest) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const rows = db()
    .prepare(
      `SELECT a.short_code code, a.name, c.created_at checkedInAt, p.name point
       FROM attendee a LEFT JOIN check_in c ON c.attendee_id = a.id LEFT JOIN reception_point p ON p.id = c.reception_point_id
       ORDER BY (c.id IS NOT NULL), a.short_code`,
    )
    .all();
  return NextResponse.json({ attendees: rows });
}
