import type { Caixa, Home, League, Shop } from "@arandu/contracts";
import { Suspense } from "react";
import { mine } from "@/app-shell/api";
import { BottomNav } from "@/app-shell/bottom-nav";
import { Dressed } from "@/app-shell/dressed";
import { EntryGate } from "@/app-shell/entry-gate";
import { ShopView } from "@/loja/shop-view";
import { Loading } from "@/ui/loading";
import { VoceView } from "@/voce/voce-view";

// The four places share the bottom nav: content scrolls above it, so it is never pushed off screen. The door reads the
// session, so it streams behind its boundary.
/**
 * The bottom nav: the person's league in its middle (the same read as Dressed's, cached for the request), and what its
 * Loja and Você sheets hold. A layout stays put across the places, so the shop is read on the way in and again after a
 * purchase (its actions update MINE), not on every screen.
 */
async function Nav() {
  const [league, shop, home, caixas] = await Promise.all([
    mine<League>("/me/league"),
    mine<Shop>("/me/shop"),
    mine<Home>("/me"),
    mine<Caixa[]>("/me/caixas"),
  ]);
  return (
    <BottomNav
      league={league}
      loja={<ShopView shop={shop} wallet={home.wallet} unopened={caixas.filter((c) => !c.openedAt)} />}
      voce={
        <Suspense fallback={<Loading />}>
          <VoceView league={league} home={home} />
        </Suspense>
      }
    />
  );
}

export default function TabsLayout({ children }: LayoutProps<"/app">) {
  return (
    <Suspense fallback={<Loading />}>
      <EntryGate>
        <Dressed>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          <Nav />
        </Dressed>
      </EntryGate>
    </Suspense>
  );
}
