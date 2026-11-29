"use client";

import type { League } from "@arandu/contracts";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { LeagueSheet } from "@/room/league-sheet";
import { NavSheet } from "./nav-sheet";
import { LEAVE_EVENT, type Leave } from "./walk-off";
import styles from "./bottom-nav.module.css";

// The app's places, each a thing from Arandu's own 3D kit (blender/props, a strip of renders), each opening its sheet
// over the screen the person is on (nav-sheet.tsx): a fish for the Loja (it takes peixinhos), a graduation cap for
// Você, and between them the person's league, its laurel. As on Clash Royale: an open place's thing rises out of the
// bar, named, and lives in a loop.

type Way = { href: string; label: string; icon: string; side: "left" | "right" };
// Each way's own thing from the 3D kit, over its name on the board: the sofa, the books, the cat tower.
const QUARTO = { href: "/app", label: "Quarto", icon: "/img/nav/quarto.webp" };
const BIBLIOTECA = { href: "/app/catalogo", label: "Biblioteca", icon: "/img/props/books.webp" };
const CAMINHO = { href: "/app/caminho", label: "Caminho", icon: "/img/nav/caminho.webp" };
// The ring Quarto → Biblioteca → Caminho → Quarto, going left: each of its screens points to the other two, each board
// to the side Arandu walks off by (walk-off.ts).
const WAYS: Record<string, Way[]> = {
  "/app": [
    { ...BIBLIOTECA, side: "left" },
    { ...CAMINHO, side: "right" },
  ],
  "/app/catalogo": [
    { ...CAMINHO, side: "left" },
    { ...QUARTO, side: "right" },
  ],
  "/app/caminho": [
    { ...QUARTO, side: "left" },
    { ...BIBLIOTECA, side: "right" },
  ],
};

/** `loja` and `voce`: what their sheets hold, read by the layout. */
export function BottomNav({ league, loja, voce }: { league: League; loja: ReactNode; voce: ReactNode }) {
  const pathname = usePathname();
  const ways = WAYS[pathname] ?? [];
  // Where Arandu is walking off to (walk-off.ts): its board stays lit and leaning its way until the screen changes, so
  // a tap shows at once on a phone too, which has no hover.
  const [going, setGoing] = useState<{ href: string; from: string } | null>(null);
  useEffect(() => {
    const onLeave = (e: Event) => setGoing({ href: (e as CustomEvent<Leave>).detail.href, from: location.pathname });
    addEventListener(LEAVE_EVENT, onLeave);
    return () => removeEventListener(LEAVE_EVENT, onLeave);
  }, []);
  const goingTo = going?.from === pathname ? going.href : null;
  return (
    <nav aria-label="Principal" className={`${styles.nav} pb-safe`}>
      {/* The ways on: a wooden board at each edge, staked on the bar and pointing out, the side Arandu walks off by. */}
      {(["left", "right"] as const).map((side) => (
        <div key={side} className={styles.edge} data-side={side}>
          {ways
            .filter((way) => way.side === side)
            .map((way) => (
              <Link
                key={way.href}
                href={way.href}
                className={styles.board}
                data-walk={side === "left" ? "left" : undefined}
                data-going={way.href === goingTo || undefined}
              >
                <Image src={way.icon} alt="" width={32} height={22} />
                {way.label}
              </Link>
            ))}
        </div>
      ))}
      <NavSheet className={styles.place} thing="fish" label="Loja" title="Loja">
        {loja}
      </NavSheet>
      <LeagueSheet league={league} className={`${styles.place} ${styles.league}`} />
      <NavSheet className={styles.place} thing="cap" label="Você" title="Você">
        {voce}
      </NavSheet>
    </nav>
  );
}
