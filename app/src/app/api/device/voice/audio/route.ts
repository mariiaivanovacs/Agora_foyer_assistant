import { NextRequest, NextResponse } from "next/server";
import { ptt, CHUNK_BYTES } from "@/lib/ptt";

export const runtime = "nodejs";

// GET ?sid=X&i=k -> base64 of PCM16 bytes [k*CHUNK, (k+1)*CHUNK). Add &format=raw for binary.
export async function GET(req: NextRequest) {
  const sid = req.nextUrl.searchParams.get("sid") || "";
  const i = Number(req.nextUrl.searchParams.get("i") || "0");
  const s = ptt.get(sid);
  if (!s?.reply) return NextResponse.json({ error: "no audio" }, { status: 404 });
  // optional &size=<bytes> (even, 2000..120000) so the device can fetch the reply in a few big pieces
  const reqSize = Number(req.nextUrl.searchParams.get("size") || "0");
  const size = reqSize >= 2000 && reqSize <= 120000 ? reqSize - (reqSize % 2) : CHUNK_BYTES;
  let chunk = s.reply.subarray(i * size, (i + 1) * size);
  // optional &gain=<0.5..3> boosts loudness past the device's 100% volume (clipped to 16-bit)
  const gain = Number(req.nextUrl.searchParams.get("gain") || "1");
  if (gain >= 0.5 && gain <= 3 && gain !== 1) {
    const out = Buffer.alloc(chunk.length - (chunk.length % 2));
    for (let p = 0; p < out.length; p += 2) {
      out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(chunk.readInt16LE(p) * gain))), p);
    }
    chunk = out;
  }
  if (req.nextUrl.searchParams.get("format") === "raw") {
    return new NextResponse(new Uint8Array(chunk), { headers: { "content-type": "application/octet-stream" } });
  }
  return new NextResponse(chunk.toString("base64"), { headers: { "content-type": "text/plain" } });
}
