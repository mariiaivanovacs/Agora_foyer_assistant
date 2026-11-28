import { NextRequest, NextResponse } from "next/server";
import { voiceTurnsAfter, lastVoiceId } from "@/lib/voice-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/voice/log?point=entrance&after=12
export async function GET(req: NextRequest) {
  const point = req.nextUrl.searchParams.get("point") || "entrance";
  const after = Number(req.nextUrl.searchParams.get("after") || "-1");
  if (after < 0) return NextResponse.json({ last: lastVoiceId(), turns: [] });
  return NextResponse.json({ last: lastVoiceId(), turns: voiceTurnsAfter(point, after) });
}
