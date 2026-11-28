import type { Home, Shop } from "@arandu/contracts";
import { mine } from "@/app-shell/api";
import { ShopView } from "@/loja/shop-view";

// Loja (L2): what GET /me/shop sells, the week's promotion first, with the wallet it is paid from.
export default async function LojaPage() {
  const [shop, home] = await Promise.all([mine<Shop>("/me/shop"), mine<Home>("/me")]);
  return <ShopView shop={shop} wallet={home.wallet} />;
}
