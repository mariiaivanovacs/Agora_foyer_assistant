import { NextRequest, NextResponse } from "next/server";
import { ptt } from "@/lib/ptt";
import { wavFromPcm16 } from "@/lib/speech";

export const runtime = "nodejs";

// GET /api/device/voice/reply?sid=X -> the whole reply as one WAV (PCM16 mono, rate from the done=1 call).
// For audio.player(...):play(url) on the device. Chunked base64 (/audio) stays available.
export async function GET(req: NextRequest) {
  const sid = req.nextUrl.searchParams.get("sid") || "";
  const s = ptt.get(sid);
  if (!s?.reply) return NextResponse.json({ error: "no audio" }, { status: 404 });
  const wav = wavFromPcm16(s.reply, s.rate || 16000);
  return new NextResponse(new Uint8Array(wav), {
    headers: { "content-type": "audio/wav", "content-length": String(wav.length), "cache-control": "no-store" },
  });
}
