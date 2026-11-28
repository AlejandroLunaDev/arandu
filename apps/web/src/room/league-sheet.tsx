"use client";

import type { League } from "@arandu/contracts";
import Image from "next/image";
import { useRef } from "react";
import styles from "./room.module.css";

const ends = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", hour: "2-digit", minute: "2-digit" });

/**
 * The Quarto's middle way: the league's button, and its table rising from the bottom as a sheet (GET /me/league, already
 * on the page). The first `promoteTop` move up at the end of the round.
 */
export function LeagueSheet({ league }: { league: League }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const { name } = league.league;
  return (
    <>
      <button type="button" className={styles.league} data-new={league.promotion || undefined} onClick={() => sheet.current?.showModal()}>
        {/* The leagues go from Calouro to Sábio: a laurel, the crown of the wise, not a trophy. */}
        <Image src="/img/props/laurel.webp" alt="" width={30} height={30} />
        {name}
        {league.promotion && <span className="sr-only">, nova liga</span>}
      </button>
      <dialog
        ref={sheet}
        className={styles.sheet}
        aria-label={`Liga ${name}`}
        // A tap on the backdrop lands on the dialog itself: it closes, as Esc does.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <header>
          <Image src="/img/props/laurel.webp" alt="" width={30} height={30} />
          <div>
            <h2>Liga {name}</h2>
            <p>
              A rodada acaba {ends.format(new Date(league.round.endsAt))} · os {league.promoteTop} primeiros sobem
            </p>
          </div>
        </header>
        <ol>
          {league.rows.map((row) => (
            <li key={row.position} data-you={row.you || undefined} data-up={row.position <= league.promoteTop || undefined}>
              <b>{row.position}</b>
              <span>{row.you ? "Você" : row.nickname}</span>
              <span>{row.sabedoria} de sabedoria</span>
            </li>
          ))}
        </ol>
        <form method="dialog">
          <button className={styles.close}>Fechar</button>
        </form>
      </dialog>
    </>
  );
}
