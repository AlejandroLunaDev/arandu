"use client";

import type { League, LeagueId } from "@arandu/contracts";
import Image from "next/image";
import { Fragment, useEffect, useState } from "react";
import { NavSheet } from "@/app-shell/nav-sheet";
import { readLeague, seePromotion } from "@/caminho/actions";
import styles from "./room.module.css";

/** What is left of the round: whole hours, or minutes in its last hour. */
function left(endsAt: string, now: number) {
  const minutes = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h` : `${minutes} min`;
}

/** The six leagues in order (rank 1 to 6, as the API counts them), each worn by Arandu: /img/leagues/<id>.webp. */
const LADDER: { id: LeagueId; name: string }[] = [
  { id: "calouro", name: "Calouro" },
  { id: "veterano", name: "Veterano" },
  { id: "monitor", name: "Monitor" },
  { id: "mestre", name: "Mestre" },
  { id: "filosofo", name: "Filósofo" },
  { id: "sabio", name: "Sábio" },
];

// While open, the table is read again this often, so the others' sabedoria moves as they study.
const REFRESH_MS = 20_000;

/** A move the person has not seen yet: up or down, and to which league. */
const moveOf = (l: League) =>
  l.promotion ? { up: true, to: l.promotion.to } : l.demotion ? { up: false, to: l.demotion.to } : null;

function Avatar({ src, name }: { src: string | null; name: string }) {
  if (src) return <Image className={styles.avatar} src={src} alt="" width={32} height={32} />;
  return (
    <span className={styles.avatar} aria-hidden>
      {name.charAt(0)}
    </span>
  );
}

/**
 * The league's place in the bottom nav (styled by `className`) and its table, in the nav's sheet (nav-sheet.tsx), from
 * GET /me/league, already read by the layout. The first `promoteTop` move up and the last `demoteBottom` move down at
 * the end of the round; nobody moves past Calouro or Sábio.
 */
export function LeagueSheet({ league: initial, className }: { league: League; className: string }) {
  const [league, setLeague] = useState(initial);
  const [open, setOpen] = useState(false);
  // Read only in the browser, when the sheet opens: the server's clock would not match the page's.
  const [now, setNow] = useState<number | null>(null);
  // Kept once read: the API clears the move when it is told it was seen, but the sheet keeps telling it.
  const [move, setMove] = useState(() => moveOf(initial));
  // Glows until the person opens it once; then the API is told, so it stays quiet on every screen.
  const [fresh, setFresh] = useState(move !== null);
  // The layout read the league again (a navigation, or the move told as seen): the sheet takes it, keeping a move it
  // already shows, and a move it brings makes the button glow.
  const [read, setRead] = useState(initial);
  if (read !== initial) {
    setRead(initial);
    setLeague(initial);
    const moved = moveOf(initial);
    if (moved) {
      setMove(moved);
      setFresh(true);
    }
  }

  useEffect(() => {
    if (!open) return;
    const read = () => {
      setNow(Date.now());
      void readLeague().then(
        (next) => {
          setLeague(next);
          // The round ended while the sheet was open: the API settled it on this read. Seen here, so told as seen.
          const moved = moveOf(next);
          if (!moved) return;
          setMove(moved);
          seePromotion().catch(() => undefined);
        },
        () => undefined,
      );
    };
    read();
    const timer = setInterval(read, REFRESH_MS);
    return () => clearInterval(timer);
  }, [open]);

  const toggle = (opened: boolean) => {
    setOpen(opened);
    if (!opened || !fresh) return;
    setFresh(false);
    seePromotion().catch(() => undefined);
  };

  const { id, name, rank } = league.league;
  const up = rank < LADDER.length ? league.promoteTop : 0;
  const down = rank > 1 ? league.demoteBottom : 0;
  const last = league.rows.length;
  const next = LADDER[rank]?.name;
  const previous = LADDER[rank - 2]?.name;

  return (
    <NavSheet
      className={className}
      // The leagues go from Calouro to Sábio: a laurel, the crown of the wise, not a trophy.
      thing="laurel"
      // Which league is on the room's wall (a plaque, rooms.ts); here only the way to its table.
      label="Liga"
      title={`Liga ${name}`}
      glow={fresh}
      extra={
        <>
          <span className="sr-only"> {initial.league.name}</span>
          {fresh && <span className="sr-only">, nova liga</span>}
        </>
      }
      onToggle={toggle}
      head={
        <>
          <header className={styles.head}>
            <Image src={`/img/leagues/${id}.webp`} alt="" width={64} height={64} />
            <div>
              <h2>Liga {name}</h2>
              {now !== null && (
                <p className={styles.ends}>
                  <svg viewBox="0 0 16 16" aria-hidden>
                    <circle cx="8" cy="8" r="6" />
                    <path d="M8 5v3l2 1.5" />
                  </svg>
                  {left(league.round.endsAt, now)}
                  <span className="sr-only"> para acabar a rodada</span>
                </p>
              )}
              {move && (
                <p className={styles.moved}>
                  {move.up ? "Você subiu" : "Você desceu"} pra {LADDER.find((l) => l.id === move.to)?.name}
                  {!move.up && ". Suas roupas e caixas continuam suas"}
                </p>
              )}
            </div>
          </header>
          <ol className={styles.ladder} aria-label="As seis ligas">
            {LADDER.map((l, i) => (
              <li key={l.id} aria-current={l.id === id || undefined} data-locked={i + 1 > rank || undefined}>
                <Image src={`/img/leagues/${l.id}.webp`} alt="" width={44} height={44} />
                <span>{l.name}</span>
              </li>
            ))}
          </ol>
        </>
      }
    >
      <ol className={styles.table}>
        {league.rows.map((row) => (
          <Fragment key={row.position}>
            {down > 0 && row.position === last - down + 1 && (
              <li className={styles.cut} data-down>
                <svg viewBox="0 0 12 12" aria-hidden>
                  <path d="M6 2v8M2 6l4 4 4-4" />
                </svg>
                Descem pra {previous}
              </li>
            )}
            <li
              data-you={row.you || undefined}
              data-up={row.position <= up || undefined}
              data-down={row.position > last - down || undefined}
            >
              <b>{row.position}</b>
              <Avatar src={row.avatarUrl} name={row.you ? "Você" : row.nickname} />
              <span>{row.you ? "Você" : row.nickname}</span>
              <span>{row.sabedoria} de sabedoria</span>
            </li>
            {row.position === up && row.position < last && (
              <li className={styles.cut} data-up>
                <svg viewBox="0 0 12 12" aria-hidden>
                  <path d="M6 10V2M2 6l4-4 4 4" />
                </svg>
                Sobem pra {next}
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </NavSheet>
  );
}
