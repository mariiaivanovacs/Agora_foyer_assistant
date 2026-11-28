import { NextRequest, NextResponse } from "next/server";
import { organizerAnswer } from "@/lib/organizer";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";

// Organizer chat. POST { messages: [{role, content}] } -> { text, changed, mode }
export async function POST(req: NextRequest) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: { role: string; content: unknown }) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10);
  if (!messages.length) return NextResponse.json({ error: "messages required" }, { status: 400 });
  return NextResponse.json(await organizerAnswer(messages));
}
