import type { ChatMessage } from "./brain";

export const CHUNK_BYTES = 9000;
export type PttSession = { parts: Map<number, Buffer>; reply?: Buffer; rate?: number; at: number };
declare global {
  var __foyerPtt: Map<string, PttSession> | undefined;
  var __foyerPttHistory: Map<string, { history: ChatMessage[]; at: number }> | undefined;
}
export const ptt: Map<string, PttSession> = (globalThis.__foyerPtt ??= new Map());
export const pttConvo = (globalThis.__foyerPttHistory ??= new Map());
