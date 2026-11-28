import { NextRequest, NextResponse } from "next/server";
import { answer, type ChatMessage } from "@/lib/brain";
import { pointExists } from "@/lib/db";

export const runtime = "nodejs";

// Text chat for the kiosk. POST { messages: [{role, content}], point }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: ChatMessage) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12) as ChatMessage[];
  if (!messages.length) return NextResponse.json({ error: "messages required" }, { status: 400 });
  const point = pointExists(body.point) ? body.point : null;
  const reply = await answer(messages, point);
  return NextResponse.json(reply);
}
