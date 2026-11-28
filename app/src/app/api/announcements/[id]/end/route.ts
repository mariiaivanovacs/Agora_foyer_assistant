import { NextRequest, NextResponse } from "next/server";
import { endAnnouncements } from "@/lib/organizer";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const { id } = await ctx.params;
  return NextResponse.json({ ok: endAnnouncements(Number(id)) === 1 });
}
