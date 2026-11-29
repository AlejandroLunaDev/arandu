"use client";

import type { League } from "@arandu/contracts";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LeagueSheet } from "@/room/league-sheet";
import { NavSheet } from "./nav-sheet";
import { LEAVE_EVENT, type Leave } from "./walk-off";
import styles from "./bottom-nav.module.css";

// The app's places, each a thing from Arandu's own 3D kit (blender/props, a strip of renders), each opening its sheet
// over the screen the person is on (nav-sheet.tsx): a fish for the Loja (it takes peixinhos), a graduation cap for
// Você, and between them the person's league, its laurel. As on Clash Royale: an open place's thing rises out of the
// bar, named, and lives in a loop.

/** A sideways swipe that takes a way: the least distance (CSS px), how much straighter than up or down, the most time (ms). */
const SWIPE = { min: 70, straight: 1.8, ms: 600 };
// Where a swipe may not start: the page's own controls, the sheets, the caixa over the screen, an open book's pages.
const NO_SWIPE = 'a, button, input, textarea, dialog, [role="dialog"], [data-pages]';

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
  // Any change of screen forgets it, a way back without a walk-off (the browser's, a phone's back gesture) included.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  const [shownAt, setShownAt] = useState(pathname);
  if (shownAt !== pathname) {
    setShownAt(pathname);
    setGoingTo(null);
  }
  useEffect(() => {
    const onLeave = (e: Event) => setGoingTo((e as CustomEvent<Leave>).detail.href);
    addEventListener(LEAVE_EVENT, onLeave);
    return () => removeEventListener(LEAVE_EVENT, onLeave);
  }, []);

  // A sideways swipe across the screen takes the way on that side, as on a phone's home screens: the finger going left
  // brings the screen on the right, by its board's link, so Arandu walks off as at a tap. Not while the finger is
  // something else's: a toy held or the room panned (run-stage: data-grab), a book held or open, a shelf zoomed in, or
  // a sheet open.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    let from: { x: number; y: number; t: number } | null = null;
    const busy = () => {
      const html = document.documentElement.dataset;
      return (
        "grab" in html || "held" in html || "book" in html || "zoom" in html || !!document.querySelector("dialog[open]")
      );
    };
    const onStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      const target = e.target instanceof Element ? e.target : null;
      from =
        e.touches.length === 1 && touch && !target?.closest(NO_SWIPE) && !busy()
          ? { x: touch.clientX, y: touch.clientY, t: e.timeStamp }
          : null;
    };
    const onMove = (e: TouchEvent) => {
      if (from && (e.touches.length > 1 || busy())) from = null;
    };
    const onEnd = (e: TouchEvent) => {
      const touch = e.changedTouches[0];
      const start = from;
      from = null;
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < SWIPE.min || Math.abs(dx) < Math.abs(dy) * SWIPE.straight || e.timeStamp - start.t > SWIPE.ms)
        return;
      nav.current?.querySelector<HTMLAnchorElement>(`[data-side="${dx < 0 ? "right" : "left"}"] a`)?.click();
    };
    addEventListener("touchstart", onStart, { passive: true });
    addEventListener("touchmove", onMove, { passive: true });
    addEventListener("touchend", onEnd, { passive: true });
    return () => {
      removeEventListener("touchstart", onStart);
      removeEventListener("touchmove", onMove);
      removeEventListener("touchend", onEnd);
    };
  }, []);
  return (
    <nav ref={nav} aria-label="Principal" className={`${styles.nav} pb-safe`}>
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
