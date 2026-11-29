"use client";

import type { Home } from "@arandu/contracts";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Patinha, patinhaWord } from "@/ui/patinha";
import { DREAM_EVENT, type Dream, WAKE_EVENT, useWalkOff } from "@/app-shell/walk-off";
import { BookPages } from "@/landing/book/book-pages";
import { greetHome } from "./actions";
import { DailyGift } from "./daily-gift";
import { DreamChat } from "./dream-chat";
import { greetingSaid, keepGreeting, readGreeting, sayGreeting, watchGreeting } from "./home-chat";
import { RoomStage, warmStudy, warmTower } from "./room-stage";
import styles from "./room.module.css";

const DAYS = ["S", "T", "Q", "Q", "S", "S", "D"];
// The API counts the week in São Paulo time (progress.repository TIME_ZONE), so "today" is that date there.
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
// Asked once per tab: a remount (strict mode, a way back to the Quarto) must not greet again while it is on its way.
let greetingAsked = false;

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
  // Arandu greets the person once per app entry (the tab), with what he remembers of them.
  const stored = useSyncExternalStore(watchGreeting, readGreeting, () => "");
  // Once per page load: back from another screen, he is past it.
  const [greeting] = useState(() => (greetingSaid() ? "" : null));
  const hello = greeting ?? (stored || undefined);
  useEffect(() => () => void (hello && sayGreeting()), [hello]);
  useEffect(() => {
    if (readGreeting() || greetingAsked) return;
    greetingAsked = true;
    greetHome()
      .then(({ reply }) => keepGreeting(reply))
      .catch((error: unknown) => console.error("Arandu's greeting could not load", error));
  }, []);
  // The "Chat" pillow: he dozes off on the sofa, and his dream opens once his eyes shut (straight away without the 3D room).
  const [dreaming, setDreaming] = useState(false);
  const dream = () => {
    const asleep = () => setDreaming(true);
    if (dispatchEvent(new CustomEvent<Dream>(DREAM_EVENT, { detail: { asleep }, cancelable: true }))) asleep();
  };
  const wake = () => {
    setDreaming(false);
    dispatchEvent(new Event(WAKE_EVENT));
  };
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
      <RoomStage hello={hello}>
        {/* A book off the shelves opens over the room: its profession's pages (the landing's). */}
        <BookPages />
        {/* Over the sofa's 3D "Chat" pillow (run-stage keeps it there): the way into Arandu's dream. Its word shows
            only without the 3D room, where there is no pillow. */}
        <button type="button" data-chat className={styles.chat} aria-label="Chat com o Arandu" onClick={dream}>
          <span aria-hidden="true">Chat</span>
        </button>
      </RoomStage>
      {dreaming && <DreamChat onWake={wake} />}
    </main>
  );
}
