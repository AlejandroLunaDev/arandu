"use client";

import type { Home } from "@arandu/contracts";
import Image from "next/image";
import { useEffect } from "react";
import { Patinha, patinhaWord } from "@/ui/patinha";
import { useWalkOff } from "@/app-shell/walk-off";
import { BookPages } from "@/landing/book/book-pages";
import { DailyGift } from "./daily-gift";
import { RoomStage, warmStudy, warmTower } from "./room-stage";
import styles from "./room.module.css";

const DAYS = ["S", "T", "Q", "Q", "S", "S", "D"];
// The API counts the week in São Paulo time (progress.repository TIME_ZONE), so "today" is that date there.
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

// S1, the room: this week's ratinhos and the wallet on one line, the day's gift, and Arandu's living room in 3D
// (RoomStage): his sofa and shelves of professions to open, as the landing's. The ways on are the bottom nav's signpost.
/** `existing`: Google just loaded the account the person already had, instead of keeping the guest (auth/callback). */
export function HomeView({ home, existing }: { home: Home; existing: boolean }) {
  const { wallet, week } = home;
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
    </main>
  );
}
