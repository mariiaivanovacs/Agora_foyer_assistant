import { setReply } from "./screen";

// Recent voice turns per reception point, so the kiosk can show live captions.
// The brain endpoint sees both the attendee's words (from Agora's speech-to-text) and our reply.
export type VoiceTurn = { id: number; point: string; role: "user" | "assistant"; text: string; at: number };

declare global {
  var __foyerVoice: { seq: number; turns: VoiceTurn[] } | undefined;
}
const store = (globalThis.__foyerVoice ??= { seq: 0, turns: [] });

export function addVoiceTurn(point: string, role: VoiceTurn["role"], text: string) {
  if (role === "assistant") {
    // Show every voice answer on the device screen too (directions, times, help).
    const q = [...store.turns].reverse().find((t) => t.point === point && t.role === "user");
    setReply(point, q?.text ?? "", text);
  }
  store.turns.push({ id: ++store.seq, point, role, text, at: Date.now() });
  if (store.turns.length > 200) store.turns.splice(0, store.turns.length - 200);
}

export function voiceTurnsAfter(point: string, after: number): VoiceTurn[] {
  return store.turns.filter((t) => t.point === point && t.id > after);
}

export function lastVoiceId(): number {
  return store.seq;
}
