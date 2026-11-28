// Speech for the Mosaico push-to-talk path: OpenAI speech-to-text and text-to-speech.
// Uses the same LLM_API_KEY / LLM_BASE_URL as the brain (must be OpenAI for audio).

const BASE = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
const STT_MODEL = process.env.STT_MODEL || "gpt-4o-mini-transcribe";
const TTS_MODEL = process.env.TTS_MODEL || "gpt-4o-mini-tts";
const TTS_VOICE = process.env.TTS_VOICE || "alloy";

export function wavFromPcm16(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const STT_PROMPT = "Event front desk. Words: Foyer, workshop, Room 204, Room 205, hardware lab, Hall A, judging, registration, QR code, Wi-Fi, FY code.";

// On silence, transcription models tend to echo the prompt back. Treat that (or a near copy) as nothing heard.
export function isPromptEcho(text: string): boolean {
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const t = norm(text);
  if (!t) return true;
  const p = norm(STT_PROMPT);
  if (p.startsWith(t.slice(0, 25)) || t.includes("event front desk") || t.startsWith("words foyer")) return true;
  const pw = new Set(p.split(" "));
  const tw = t.split(" ");
  const overlap = tw.filter((w) => pw.has(w)).length / tw.length;
  return tw.length >= 5 && overlap > 0.8;
}

export async function speechToText(pcm: Buffer, rate: number): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(wavFromPcm16(pcm, rate))], { type: "audio/wav" }), "speech.wav");
  form.append("model", STT_MODEL);
  form.append("language", "en");
  form.append("prompt", STT_PROMPT);
  const r = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: form,
  });
  if (!r.ok) throw new Error(`STT ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  const text = String(d.text || "").trim();
  return isPromptEcho(text) ? "" : text;
}

// Linear resample of PCM16 mono.
export function resamplePcm16(pcm: Buffer, from: number, to: number): Buffer {
  if (from === to) return pcm;
  const inN = Math.floor(pcm.length / 2);
  const outN = Math.floor((inN * to) / from);
  const out = Buffer.alloc(outN * 2);
  for (let i = 0; i < outN; i++) {
    const pos = (i * from) / to;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, inN - 1);
    const f = pos - i0;
    const v = pcm.readInt16LE(i0 * 2) * (1 - f) + pcm.readInt16LE(i1 * 2) * f;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), i * 2);
  }
  return out;
}

export async function textToSpeechPcm(text: string, rate: number): Promise<Buffer> {
  const r = await fetch(`${BASE}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.LLM_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: TTS_MODEL,
      voice: TTS_VOICE,
      input: text,
      response_format: "pcm", // 24 kHz, 16-bit, mono, little-endian
      instructions: "Friendly, clear front-desk voice. Speak at a calm pace.",
    }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const pcm24 = Buffer.from(await r.arrayBuffer());
  return resamplePcm16(pcm24, 24000, rate);
}
