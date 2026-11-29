"use server";

import type { Conversations, HomeChatReply } from "@arandu/contracts";
import { api } from "@/app-shell/api";

// The Quarto's talk with Arandu (POST /arandu/home), run on this server in the person's session; the API validates
// every body.

/** Arandu's greeting as the person comes into the app: a new session, its first line his. */
export async function greetHome(): Promise<HomeChatReply> {
  return api<HomeChatReply>("/arandu/home", { method: "POST", body: {} });
}

/** The person's next line in the dream, in `sessionId`'s talk (a new one without it). */
export async function talkHome(message: string, sessionId: string | null): Promise<HomeChatReply> {
  const said = typeof message === "string" ? message.trim().slice(0, 1000) : "";
  if (!said) throw new Error("No message");
  return api<HomeChatReply>("/arandu/home", { method: "POST", body: { message: said, sessionId: sessionId ?? undefined } });
}

/** S2: everything the person and Arandu said, newest first. */
export async function pastConversations(): Promise<Conversations> {
  return api<Conversations>("/arandu/memory/conversations");
}

/** The person deletes their Quarto chats; what Arandu learned from them stays with him. */
export async function forgetChats(): Promise<void> {
  await api<void>("/arandu/home/conversations", { method: "DELETE" });
}
