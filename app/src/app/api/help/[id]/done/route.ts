import { NextRequest, NextResponse } from "next/server";
import { db, nowIso } from "@/lib/db";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const { id } = await ctx.params;
  const r = db().prepare("UPDATE help_request SET status='done', resolved_at=? WHERE id=? AND status='open'").run(nowIso(), Number(id));
  return NextResponse.json({ ok: r.changes === 1 });
}
