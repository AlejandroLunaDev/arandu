"use client";

import type { Home, League } from "@arandu/contracts";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { Patinha, patinhaWord } from "@/ui/patinha";
import { useWalkOff } from "@/app-shell/walk-off";
import { BookPages } from "@/landing/book/book-pages";
import { DailyGift } from "./daily-gift";
import { LeagueSheet } from "./league-sheet";
import { RoomStage, warmStudy, warmTower } from "./room-stage";
import styles from "./room.module.css";

const DAYS = ["S", "T", "Q", "Q", "S", "S", "D"];
// The API counts the week in São Paulo time (progress.repository TIME_ZONE), so "today" is that date there.
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

// S1, the room: this week's ratinhos and the wallet on one line, the day's gift, and under the room three ways on, as on
// Clash Royale's home: the catalog (an arrow left: Arandu walks off that way), the league in the middle (a sheet, GET
// /me/league) and Continuar (an arrow right, the book the person is on, GET /me: he walks off right, to the path).
// Between them, Arandu's living room in 3D (RoomStage): his sofa, and shelves of professions to open, as the landing's.
/** A way's outline: an arrow to the side Arandu walks off by, drawn so its line follows the point. */
const Arrow = ({ to }: { to: "left" | "right" }) => (
  <svg className={styles.arrow} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={to === "left" ? "20,1 99,1 99,99 20,99 1,50" : "1,1 80,1 99,50 80,99 1,99"} vectorEffect="non-scaling-stroke" />
  </svg>
);

/** `existing`: Google just loaded the account the person already had, instead of keeping the guest (auth/callback). */
export function HomeView({ home, league, existing }: { home: Home; league: League; existing: boolean }) {
  const { wallet, week, current } = home;
  const today = dayFormat.format(new Date());
  // Said once: a reload or a way back must not say it again.
  useEffect(() => {
    if (existing) history.replaceState(null, "", "/app");
  }, [existing]);
  // He walks off towards the way tapped: right to the path, left to the study's catalog, each loading meanwhile, so it
  // shows no loading.
  useWalkOff("/app/caminho", "Tô indo pro caminho!", warmTower);
  useWalkOff("/app/catalogo", "Vou pegar um livro!", warmStudy);
  return (
    <main className={styles.room}>
      <h1 className="sr-only">Quarto</h1>
      <header className={styles.top}>
        <section className={styles.week} aria-label={`${week.studied}${week.goal ? ` de ${week.goal}` : ""} dias esta semana`}>
          <div aria-hidden="true">
            {week.days.map((day, i) => (
              <span key={day.date} data-on={day.studied || undefined} data-today={day.date === today || undefined}>
                <Image src="/img/props/mouse.webp" alt="" width={20} height={13} />
                <i>{DAYS[i]}</i>
              </span>
            ))}
          </div>
        </section>
        <p>
          <Patinha />
          {wallet.currency}
          <span className="sr-only"> {patinhaWord(wallet.currency)}</span>
        </p>
        <p>
          <Image src="/img/props/fish.webp" alt="" width={26} height={17} />
          {wallet.peixinhos}
          <span className="sr-only"> peixinhos</span>
        </p>
      </header>
      {existing && (
        <p role="status" className={styles.existing}>
          Você já tinha uma conta, voltamos pra ela.
        </p>
      )}
      <DailyGift amount={wallet.dailyGift} />
      <RoomStage>
        {/* A book off the shelves opens over the room: its profession's pages (the landing's). */}
        <BookPages />
      </RoomStage>
      <nav className={styles.ways} aria-label="Para onde ir">
        <Link className={styles.side} href="/app/catalogo" data-walk="left">
          <Arrow to="left" />
          <Image src="/img/props/books.webp" alt="" width={41} height={30} />
          Catálogo
        </Link>
        <LeagueSheet league={league} />
        {/* The path, or the catalog while there is no book yet: the cat tower's house, as the nav had it. */}
        <Link
          className={styles.side}
          href={current ? "/app/caminho" : "/app/catalogo"}
          data-to="right"
          aria-label={
            !current
              ? "Escolher um livro"
              : current.nextTopic === null
                ? `Ver o caminho: ${current.name}, completo`
                : `Continuar: ${current.name}, capítulo ${current.nextTopic + 1}`
          }
        >
          <Arrow to="right" />
          <Image src="/img/nav/caminho.webp" alt="" width={48} height={48} />
          {current ? "Caminho" : "Escolher"}
        </Link>
      </nav>
    </main>
  );
}
