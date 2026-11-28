import type { Home, League } from "@arandu/contracts";
import { mine } from "@/app-shell/api";
import { HomeView } from "@/room/home";

// Quarto (S1), the app's home. No loading boundary of its own: on the way back from the path the path stays on screen
// while Arandu leaps off and this loads (app-shell/walk-off.ts); a first visit waits in the tabs' boundary.
export default async function QuartoPage({ searchParams }: { searchParams: Promise<{ conta?: string | string[] }> }) {
  const [home, league, { conta }] = await Promise.all([mine<Home>("/me"), mine<League>("/me/league"), searchParams]);
  return <HomeView home={home} league={league} existing={conta === "existente"} />;
}
