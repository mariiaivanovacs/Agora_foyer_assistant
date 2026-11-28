import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { llmConfigured } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const n = (db().prepare("SELECT COUNT(*) n FROM attendee").get() as { n: number }).n;
  return NextResponse.json({
    ok: true,
    attendees: n,
    brain: llmConfigured() ? "llm" : "rules",
    agoraKeys: !!(process.env.AGORA_APP_ID && process.env.AGORA_APP_CERTIFICATE),
  });
}
