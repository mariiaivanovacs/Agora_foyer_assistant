"use client";
import { useCallback, useRef, useState } from "react";
import type { IAgoraRTCClient, IMicrophoneAudioTrack } from "agora-rtc-sdk-ng";

export type VoiceState = "off" | "starting" | "listening" | "speaking" | "error";

// Joins the Agora channel where our voice agent (brain = /api/llm) is waiting.
export function useVoice(point: string) {
  const [state, setState] = useState<VoiceState>("off");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const meter = useRef<number | null>(null);
  const ref = useRef<{ client?: IAgoraRTCClient; mic?: IMicrophoneAudioTrack; agentId?: string }>({});

  const stop = useCallback(async () => {
    const { client, mic, agentId } = ref.current;
    ref.current = {};
    if (meter.current) clearInterval(meter.current);
    setMicLevel(0);
    mic?.close();
    await client?.leave().catch(() => {});
    if (agentId) fetch("/api/agent/stop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agentId }) });
    setState("off");
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setState("starting");
    try {
      const res = await fetch("/api/agent/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ point }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error === "voice_not_configured" ? "Voice isn't set up yet. Type your question below." : data.detail || data.error);
      const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
      AgoraRTC.setLogLevel(3);
      // Get the microphone first: if it fails, nothing is joined and the agent is stopped.
      let mic: IMicrophoneAudioTrack;
      try {
        mic = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true });
      } catch (err) {
        fetch("/api/agent/stop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agentId: data.agentId }) });
        const name = (err as { code?: string; message?: string }).code || "";
        throw new Error(
          name === "PERMISSION_DENIED"
            ? "Microphone blocked. Allow it in the browser, then try again. You can also type below."
            : "Microphone is busy or unavailable. Close other apps using it (Zoom, Meet, other tabs), then try again. You can also type below.",
        );
      }
      const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      ref.current = { client, mic, agentId: data.agentId };
      // Only say "Listening" once the agent is actually in the channel; speech before that is lost.
      let agentReady = false;
      client.on("user-published", async (user, mediaType) => {
        await client.subscribe(user, mediaType);
        if (mediaType === "audio") {
          user.audioTrack?.play();
          agentReady = true;
          setState("listening");
        }
      });
      client.enableAudioVolumeIndicator();
      client.on("volume-indicator", (vols) => {
        if (!ref.current.client || !agentReady) return;
        const agent = vols.find((v) => v.uid !== data.uid);
        setState(agent && agent.level > 5 ? "speaking" : "listening");
      });
      await client.join(data.appId, data.channel, data.token, data.uid);
      await client.publish([mic]);
      meter.current = window.setInterval(() => setMicLevel(mic.getVolumeLevel()), 150);
      if (agentReady) setState("listening");
    } catch (e) {
      setError((e as Error).message);
      await stop();
      setState("error");
    }
  }, [point, stop]);

  return { state, error, micLevel, start, stop };
}
