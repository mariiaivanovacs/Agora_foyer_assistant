import { NextRequest, NextResponse } from "next/server";
import { pointExists } from "@/lib/db";
import { deviceAllowed } from "@/lib/auth";
import { answer, llmConfigured, type ChatMessage } from "@/lib/brain";
import { speechToText, textToSpeechPcm } from "@/lib/speech";
import { addVoiceTurn } from "@/lib/voice-log";
import { ptt, pttConvo, CHUNK_BYTES, type PttSession } from "@/lib/ptt";

export const runtime = "nodejs";

// Push-to-talk from the Mosaico.
// 1) POST ?point=&rate=16000&sid=X&part=n   body: base64 PCM16 mono LE (parts in order, from 0)
// 2) POST ?point=&rate=16000&sid=X&done=1   -> { heard, text, rate, chunks, bytes }
// 3) GET /api/device/voice/audio?sid=X&i=k  -> base64 PCM16 chunk (CHUNK_BYTES raw)

const convo = pttConvo;

function gc() {
  const now = Date.now();
  for (const [k, v] of ptt) if (now - v.at > 5 * 60_000) ptt.delete(k);
}

function decodeBody(raw: Buffer): Buffer {
  const head = raw.subarray(0, 64).toString("latin1");
  if (/^[A-Za-z0-9+/=\s]+$/.test(head)) return Buffer.from(raw.toString("latin1").replace(/\s+/g, ""), "base64");
  return raw;
}

export async function POST(req: NextRequest) {
  if (!deviceAllowed(req)) return NextResponse.json({ error: "bad device key" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const point = pointExists(q.get("point")) ? (q.get("point") as string) : "entrance";
  const rate = Math.max(8000, Math.min(48000, Number(q.get("rate") || 16000)));
  const sid = (q.get("sid") || "").slice(0, 64);
  if (!sid) return NextResponse.json({ error: "sid required" }, { status: 400 });
  gc();
  const s: PttSession = ptt.get(sid) ?? { parts: new Map(), at: Date.now() };
  ptt.set(sid, s);
  s.at = Date.now();

  if (!q.get("done")) {
    const part = Number(q.get("part") || s.parts.size);
    const buf = decodeBody(Buffer.from(await req.arrayBuffer()));
    s.parts.set(part, buf);
    return NextResponse.json({ ok: true, part, bytes: buf.length });
  }

  if (!llmConfigured()) return NextResponse.json({ error: "voice needs LLM_API_KEY" }, { status: 503 });
  const pcm = Buffer.concat([...s.parts.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]));
  s.parts.clear();
  if (pcm.length < rate * 2 * 0.4) {
    return NextResponse.json({ heard: "", text: "I didn't catch that. Hold the screen while you speak.", rate, chunks: 0, bytes: 0 });
  }
  try {
    const t0 = Date.now();
    const heard = await speechToText(pcm, rate);
    const t1 = Date.now();
    if (!heard) return NextResponse.json({ heard: "", text: "I didn't catch that. Please try again.", rate, chunks: 0, bytes: 0 });

    // Keep a short conversation per reception point (2 minutes), so follow-ups work.
    const c = convo.get(point);
    const history: ChatMessage[] = c && Date.now() - c.at < 120_000 ? c.history : [];
    history.push({ role: "user", content: heard });
    addVoiceTurn(point, "user", heard);
    const reply = await answer(history.slice(-8), point, { brief: true });
    history.push({ role: "assistant", content: reply.text });
    convo.set(point, { history: history.slice(-8), at: Date.now() });
    addVoiceTurn(point, "assistant", reply.text);
    const t2 = Date.now();

    const spoken = reply.text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    const audio = await textToSpeechPcm(spoken, rate);
    s.reply = audio;
    s.rate = rate;
    const t3 = Date.now();
    console.log(`[ptt] ${point} heard="${heard}" stt=${t1 - t0}ms brain=${t2 - t1}ms tts=${t3 - t2}ms audio=${audio.length}B`);
    return NextResponse.json({
      heard,
      text: spoken,
      needsHuman: reply.needsHuman,
      rate,
      bytes: audio.length,
      chunks: Math.ceil(audio.length / CHUNK_BYTES),
      chunkBytes: CHUNK_BYTES,
      wavUrl: `/api/device/voice/reply?sid=${encodeURIComponent(sid)}`,
    });
  } catch (e) {
    console.error("[ptt]", (e as Error).message);
    return NextResponse.json({ error: "voice_failed", detail: (e as Error).message, text: "Sorry, I couldn't hear that. Please type on the kiosk or ask staff." }, { status: 502 });
  }
}
