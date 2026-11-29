import type { Source } from "@arandu/contracts";

// The Quarto's talk with Arandu, held by the tab: his greeting as the person comes into the app (once per tab) and
// what was said in the dream since, so the dream picks up where it was after a walk to the path and back, or a reload.

export type Said = { who: "arandu" | "you"; text: string; sources: Source[] };
export type HomeChat = { sessionId: string | null; said: Said[] };

const KEY = "arandu:home-chat";
let kept = "";
const listeners = new Set<() => void>();

/** The talk as stored, "" when there is none: the same string between reads, for useSyncExternalStore. */
export const readChat = () => {
  try {
    return (kept ||= sessionStorage.getItem(KEY) ?? "");
  } catch {
    return kept;
  }
};

export const watchChat = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function keepChat(chat: HomeChat) {
  kept = JSON.stringify(chat);
  try {
    sessionStorage.setItem(KEY, kept);
  } catch {
    // No storage (private mode, quota): the tab's copy holds the talk until a reload.
  }
  listeners.forEach((listener) => listener());
}

export function parseChat(stored: string): HomeChat | null {
  if (!stored) return null;
  try {
    return JSON.parse(stored) as HomeChat;
  } catch {
    return null;
  }
}
