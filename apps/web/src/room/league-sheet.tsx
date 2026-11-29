"use client";

import type { League } from "@arandu/contracts";
import Image from "next/image";
import { Fragment, useEffect, useState } from "react";
import { NavSheet } from "@/app-shell/nav-sheet";
import { readLeague, seePromotion } from "@/caminho/actions";
import styles from "./room.module.css";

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
 * GET /me/league, already read by the layout. The league is the range the person's total sabedoria is in: reaching the
 * next range moves them up, falling below theirs moves them down. The table is company; it decides nothing.
 */
export function LeagueSheet({ league: initial, className }: { league: League; className: string }) {
  const [league, setLeague] = useState(initial);
  const [open, setOpen] = useState(false);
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
      void readLeague().then(
        (next) => {
          setLeague(next);
          // The person crossed a range while the sheet was open (in another tab). Seen here, so told as seen.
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

  const { id, name, rank, min, max } = league.league;
  // The six leagues in order (rank 1 to 6), each worn by Arandu: /img/leagues/<id>.webp.
  const { sabedoria, next, leagues } = league;
  // Along the thread, from Calouro's cat to Sábio's: past the cats below, and into this league's range.
  const at = (step: number) => Math.min(1, Math.max(0, step / (leagues.length - 1)));
  const to = at(rank - 1 + (max === null ? 0 : (sabedoria - min) / (max - min)));
  // On opening it runs from where the person came from: the start of the range, or the league they left.
  const from = at(move ? (move.up ? rank - 1.12 : rank + 0.1) : rank - 1);
  const thread = (el: HTMLElement | null) => {
    el?.style.setProperty("--from", String(from));
    el?.style.setProperty("--to", String(to));
  };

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
          <header className={styles.head} data-moved={move ? "" : undefined}>
            <Image src={`/img/leagues/${id}.webp`} alt="" width={64} height={64} />
            <div>
              <h2>Liga {name}</h2>
              <p>
                <b>{sabedoria}</b> de sabedoria
                {next && ` · faltam ${next.missing} pra ${next.name}`}
              </p>
              {move && (
                <p className={styles.moved}>
                  {move.up ? "Você subiu" : "Você desceu"} pra {leagues.find((l) => l.id === move.to)?.name}
                  {!move.up && ". Suas roupas e caixas continuam suas"}
                </p>
              )}
            </div>
          </header>
          <div className={styles.ladder}>
            <ol aria-label="As seis ligas">
              {leagues.map((l, i) => (
                <li
                  key={l.id}
                  aria-current={l.id === id || undefined}
                  data-locked={i + 1 > rank || undefined}
                  data-arrived={(l.id === id && move?.up) || undefined}
                >
                  <Image src={`/img/leagues/${l.id}.webp`} alt="" width={44} height={44} />
                  <span>{l.name}</span>
                  <small>{l.min}</small>
                </li>
              ))}
            </ol>
            <div
              className={styles.thread}
              role="img"
              aria-label={max === null ? `${sabedoria} de sabedoria, no topo` : `${sabedoria} de sabedoria, entre ${min} e ${max}`}
            >
              {leagues.map((l, i) => (
                <i key={l.id} data-on={i < rank || undefined} />
              ))}
              <span ref={thread} />
            </div>
          </div>
        </>
      }
    >
      <ol className={styles.table}>
        {league.rows.map((row, i) => (
          <Fragment key={row.position}>
            {/* Below the best 20, the person comes at their real position, after a gap. */}
            {i > 0 && row.position > (league.rows[i - 1]?.position ?? 0) + 1 && (
              <li className={styles.gap} aria-hidden>
                …
              </li>
            )}
            <li data-you={row.you || undefined}>
              <b>{row.position}</b>
              <Avatar src={row.avatarUrl} name={row.nickname} />
              {/* The person by the nickname they chose in Você, told apart by the row's highlight. */}
              <span>
                {row.nickname}
                {row.you && <span className="sr-only">, você</span>}
              </span>
              <span>{row.sabedoria} de sabedoria</span>
            </li>
          </Fragment>
        ))}
      </ol>
    </NavSheet>
  );
}
