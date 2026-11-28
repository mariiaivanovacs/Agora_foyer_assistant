import { NextRequest, NextResponse } from "next/server";
import { AgoraClient, Agent, Area, CustomLLM, DeepgramSTT, MiniMaxTTS, ExpiresIn, generateRtcToken } from "agora-agents";
import { pointExists } from "@/lib/db";
import { sessions } from "@/lib/agent-sessions";

export const runtime = "nodejs";

const AGENT_UID = 1000;

// POST { point } -> starts an Agora voice agent whose brain is our /api/llm endpoint.
// Returns what the browser needs to join the same RTC channel.
export async function POST(req: NextRequest) {
  const appId = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;
  // Public address Agora will call. Env wins; otherwise use the HTTPS address the kiosk was opened on (tunnel/VPS).
  const fwdHost = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const fwdProto = req.headers.get("x-forwarded-proto") || "";
  let fileUrl = "";
  try {
    // Non-secret: the current public tunnel address, so the kiosk on localhost can still start voice.
    fileUrl = (await import("node:fs")).readFileSync((await import("node:path")).join(process.cwd(), "data", "public-url.txt"), "utf8").trim();
  } catch {}
  const publicUrl =
    process.env.PUBLIC_BASE_URL ||
    fileUrl ||
    (fwdProto === "https" && fwdHost && !/^(localhost|127\.|172\.|192\.168\.|10\.)/.test(fwdHost) ? `https://${fwdHost}` : "");
  if (!appId || !appCertificate) {
    return NextResponse.json({ error: "voice_not_configured", detail: "AGORA_APP_ID / AGORA_APP_CERTIFICATE missing" }, { status: 503 });
  }
  if (!publicUrl) {
    return NextResponse.json({ error: "voice_not_configured", detail: "Open the kiosk on the public HTTPS address (tunnel or VPS), or set PUBLIC_BASE_URL" }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const point = pointExists(body.point) ? body.point : "entrance";
  const channel = `foyer-${point}-${Date.now()}`;
  const userUid = Math.floor(100000 + Math.random() * 800000);

  const client = new AgoraClient({ area: Area.US, appId, appCertificate });
  // Wait for a real pause before treating the turn as finished, so a sentence isn't cut in two.
  const agent = new Agent({
    client,
    turnDetection: {
      language: "en-US",
      config: {
        start_of_speech: { mode: "vad", vad_config: { interrupt_duration_ms: 200, prefix_padding_ms: 400 } },
        end_of_speech: { mode: "semantic", semantic_config: { silence_duration_ms: 700, max_wait_ms: 2500 } },
      },
    },
  })
    .withStt(new DeepgramSTT({ model: "nova-3", language: "en", smartFormat: true, punctuation: true }))
    .withLlm(
      new CustomLLM({
        url: `${publicUrl.replace(/\/$/, "")}/api/llm/chat/completions?point=${encodeURIComponent(point)}`,
        apiKey: process.env.FOYER_LLM_KEY || "foyer-local",
        model: "foyer-brain",
        greetingMessage: "Hi, I'm Foyer, your front desk. How can I help?",
        failureMessage: "Sorry, I didn't catch that. Could you say it again?",
        maxHistory: 12,
      }),
    )
    .withTts(new MiniMaxTTS({ model: "speech_2_6_turbo", voiceId: "English_captivating_female1" }));

  const session = agent.createSession({
    name: channel,
    channel,
    agentUid: String(AGENT_UID),
    remoteUids: [String(userUid)],
    idleTimeout: 60,
    expiresIn: ExpiresIn.hours(1),
  });
  try {
    const agentId = await session.start();
    sessions.set(agentId, session);
    const token = generateRtcToken({ appId, appCertificate, channel, uid: userUid, expirySeconds: 3600 });
    return NextResponse.json({ appId, channel, uid: userUid, token, agentId });
  } catch (e) {
    console.error("[agent/start]", e);
    return NextResponse.json({ error: "agent_start_failed", detail: (e as Error).message }, { status: 502 });
  }
}
