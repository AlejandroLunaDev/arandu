import type { League } from "@arandu/contracts";
import { Suspense } from "react";
import { mine } from "@/app-shell/api";
import { BottomNav } from "@/app-shell/bottom-nav";
import { Dressed } from "@/app-shell/dressed";
import { EntryGate } from "@/app-shell/entry-gate";
import { Loading } from "@/ui/loading";

// The four places share the bottom nav: content scrolls above it, so it is never pushed off screen. The door reads the
// session, so it streams behind its boundary.
/** The bottom nav, with the person's league in its middle (the same read as Dressed's, cached for the request). */
async function Nav() {
  return <BottomNav league={await mine<League>("/me/league")} />;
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
