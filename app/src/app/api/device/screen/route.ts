import { NextRequest, NextResponse } from "next/server";
import { pointExists } from "@/lib/db";
import { currentScreen } from "@/lib/screen";

export const runtime = "nodejs";

// GET /api/device/screen?point=entrance  -> what the device should show now.
// ?format=text gives "STATE|TITLE|SUBTITLE|COLOR|SOUND|CHECKEDIN|REGISTERED|ANNOUNCEMENT|QUESTION|REPLY" for simple Lua parsing.
// QUESTION/REPLY are the last voice answer (empty when none); line breaks in REPLY become " · ".
export async function GET(req: NextRequest) {
  const point = req.nextUrl.searchParams.get("point") || "entrance";
  if (!pointExists(point)) return NextResponse.json({ error: "unknown point" }, { status: 404 });
  const s = currentScreen(point);
  if (req.nextUrl.searchParams.get("format") === "text") {
    const flat = (t: string | null | undefined) => (t || "").replace(/\|/g, "/").replace(/\s*\n+\s*/g, " · ");
    return new NextResponse([s.state, s.title, s.subtitle, s.color, s.sound, s.checkedIn, s.registered, flat(s.announcement), flat(s.reply?.question), flat(s.reply?.text)].join("|"), {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.json(s);
}
