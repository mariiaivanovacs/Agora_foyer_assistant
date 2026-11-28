import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  seedDemo(db());
  return NextResponse.json({ ok: true });
}
