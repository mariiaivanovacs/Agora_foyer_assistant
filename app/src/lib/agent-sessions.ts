import type { AgentSession } from "agora-agents";

declare global {
  var __foyerSessions: Map<string, AgentSession> | undefined;
}
export const sessions: Map<string, AgentSession> = (globalThis.__foyerSessions ??= new Map());
