import { NextRequest, NextResponse } from "next/server";
import { answer, type ChatMessage } from "@/lib/brain";
import { pointExists } from "@/lib/db";
import { addVoiceTurn } from "@/lib/voice-log";

export const runtime = "nodejs";

// OpenAI-compatible endpoint that Agora Conversational AI calls as its "custom LLM".
// Our brain runs the tools and returns one answer, streamed back as OpenAI SSE chunks.
export async function POST(req: NextRequest) {
  const expected = process.env.FOYER_LLM_KEY;
  if (expected && req.headers.get("authorization") !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const point = req.nextUrl.searchParams.get("point");
  const history = ((body.messages || []) as ChatMessage[])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12);
  const pt = pointExists(point) ? point : "entrance";
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  console.log(`[voice] ${pt} heard: ${lastUser?.content ?? "(nothing)"}`);
  if (lastUser?.content) addVoiceTurn(pt, "user", lastUser.content);
  const reply = history.length
    ? await answer(history, pointExists(point) ? point : null)
    : { text: "Hi, I'm Foyer. How can I help?" };

  if (history.length) addVoiceTurn(pt, "assistant", reply.text);
  const id = `chatcmpl-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);
  const model = body.model || "foyer-brain";
  const chunk = (delta: Record<string, unknown>, finish: string | null = null) =>
    `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;

  if (body.stream === false) {
    return NextResponse.json({
      id, object: "chat.completion", created, model,
      choices: [{ index: 0, message: { role: "assistant", content: reply.text }, finish_reason: "stop" }],
    });
  }

  const enc = new TextEncoder();
  const parts = reply.text.match(/[^.!?]+[.!?]*\s*/g) || [reply.text];
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(enc.encode(chunk({ role: "assistant", content: "" })));
      for (const p of parts) controller.enqueue(enc.encode(chunk({ content: p })));
      controller.enqueue(enc.encode(chunk({}, "stop")));
      controller.enqueue(enc.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" },
  });
}
