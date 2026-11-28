"use server";

import type { ShopItemId, ShopPurchase } from "@arandu/contracts";
import { updateTag } from "next/cache";
import { ApiError, MINE, api } from "@/app-shell/api";

const ITEMS: readonly ShopItemId[] = ["marcador", "peixinhos", "vida", "caixa_comum", "caixa_media", "caixa_premium", "promotion"];
const REFUSALS = ["not_enough_currency", "not_enough_peixinhos", "promotion_bought", "marcadores_full"] as const;
export type BuyRefusal = (typeof REFUSALS)[number];

/** L2: buys one shop item (POST /me/shop/:item). A refusal takes nothing; the wallet changed either way, so reads drop. */
export async function buy(item: ShopItemId): Promise<ShopPurchase | { refused: BuyRefusal }> {
  if (!ITEMS.includes(item)) throw new Error("Not a shop item");
  try {
    return await api<ShopPurchase>(`/me/shop/${item}`, { method: "POST" });
  } catch (error) {
    if (error instanceof ApiError && REFUSALS.includes(error.code as BuyRefusal)) return { refused: error.code as BuyRefusal };
    throw error;
  } finally {
    updateTag(MINE);
  }
}
