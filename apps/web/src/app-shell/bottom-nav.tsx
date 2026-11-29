"use client";

import type { League } from "@arandu/contracts";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LeagueSheet } from "@/room/league-sheet";
import { LEAVE_EVENT, type Leave } from "./walk-off";
import styles from "./bottom-nav.module.css";

// The app's places, each a thing from Arandu's own 3D kit (blender/props, a strip of renders): a fish for the Loja (it
// takes peixinhos), a graduation cap for Você, and between them the person's league, its laurel, which opens its
// table. As on Clash Royale: the current place's thing rises out of the bar, named, and lives in a loop.
const PLACES = [
  { href: "/app/loja", label: "Loja", thing: "fish" },
  { href: "/app/voce", label: "Você", thing: "cap" },
] as const;

type Way = { href: string; label: string; icon: string; side: "left" | "center" | "right" };
// Each way's own thing from the 3D kit, over its name on the board: the sofa, the books, the cat tower.
const QUARTO = { href: "/app", label: "Quarto", icon: "/img/nav/quarto.webp" };
const BIBLIOTECA = { href: "/app/catalogo", label: "Biblioteca", icon: "/img/props/books.webp" };
const CAMINHO = { href: "/app/caminho", label: "Caminho", icon: "/img/nav/caminho.webp" };
// The ring Quarto → Biblioteca → Caminho → Quarto, going left: each of its screens points to the other two, each board
// to the side Arandu walks off by (walk-off.ts). Anywhere else the signpost points to all three, home in the middle.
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
const ELSEWHERE: Way[] = [
  { ...CAMINHO, side: "left" },
  { ...QUARTO, side: "center" },
  { ...BIBLIOTECA, side: "right" },
];

export function BottomNav({ league }: { league: League }) {
  const pathname = usePathname();
  // Where the app is going while Arandu walks off (walk-off.ts): current already, as the tap asked.
  const [going, setGoing] = useState<{ href: string; from: string } | null>(null);
  useEffect(() => {
    const onLeave = (e: Event) => setGoing({ href: (e as CustomEvent<Leave>).detail.href, from: location.pathname });
    addEventListener(LEAVE_EVENT, onLeave);
    return () => removeEventListener(LEAVE_EVENT, onLeave);
  }, []);
  const ways = WAYS[pathname] ?? ELSEWHERE;
  const at = going && going.from === pathname ? going.href : pathname;
  const place = ({ href, label, thing }: (typeof PLACES)[number]) => (
    <Link key={href} href={href} aria-current={at.startsWith(href) ? "page" : undefined} className={styles.place}>
      <span data-thing={thing} />
      <span>{label}</span>
    </Link>
  );
  return (
    <nav aria-label="Principal" className={`${styles.nav} pb-safe`}>
      {/* The ways on: a wooden board at each edge, staked on the bar and pointing out, the side Arandu walks off by;
          home, when it is one, a plain board in the middle. */}
      {(["left", "center", "right"] as const).map((side) => (
        <div key={side} className={styles.edge} data-side={side}>
          {ways
            .filter((way) => way.side === side)
            .map((way) => (
              <Link key={way.href} href={way.href} className={styles.board} data-walk={side === "left" ? "left" : undefined}>
                <Image src={way.icon} alt="" width={32} height={22} />
                {way.label}
              </Link>
            ))}
        </div>
      ))}
      {place(PLACES[0])}
      <LeagueSheet league={league} className={`${styles.place} ${styles.league}`} />
      {place(PLACES[1])}
    </nav>
  );
}
