"use server";

import type { Avatar, AvatarUpdate, CatAvatar, Wardrobe, WardrobeUpdate } from "@arandu/contracts";
import { updateTag } from "next/cache";
import { ApiError, MINE, api } from "@/app-shell/api";
import { CATS, NICKNAME } from "./cats";

/**
 * The person's cat (PUT /me/avatar) and, unless null (unchanged), their nickname in the league (PUT /me/wardrobe). A
 * nickname the API refuses comes back as refused; the cat was saved by then, so reads drop either way.
 */
export async function saveProfile(cat: CatAvatar, nickname: string | null): Promise<{ refused: "nickname" } | null> {
  if (!CATS.includes(cat)) throw new Error("Not a cat avatar");
  const name = nickname?.trim() ?? null;
  if (name !== null && !NICKNAME.test(name)) return { refused: "nickname" };
  try {
    await api<Avatar>("/me/avatar", { method: "PUT", body: { cat } satisfies AvatarUpdate });
    if (name !== null) await api<Wardrobe>("/me/wardrobe", { method: "PUT", body: { nickname: name } satisfies WardrobeUpdate });
    return null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return { refused: "nickname" };
    throw error;
  } finally {
    updateTag(MINE);
  }
}
