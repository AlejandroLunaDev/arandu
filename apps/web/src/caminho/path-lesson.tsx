"use client";

import type {
  CaixaContents,
  Home,
  LessonResult,
  Wallet,
} from "@arandu/contracts";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import styles from "@/onboarding/onboarding.module.css";
import p from "@/onboarding/path.module.css";
import { ChapterView } from "@/onboarding/chapter-view";
import { CaixaOpening } from "@/ui/caixa";
import { Cat } from "@/ui/cat";
import { Patinha, patinhaWord } from "@/ui/patinha";
import { Loading } from "@/ui/loading";
import { MainButton } from "@/ui/main-button";
import { useAttempt } from "@/ui/use-attempt";
import { continueLesson, finishLesson, openCaixa } from "./actions";
import {
  type LessonEntry,
  enteredLesson,
  keepLesson,
  leaveLesson,
  markBookDone,
  readEntry,
} from "./lesson-entry";
import c from "./caminho.module.css";

const DAYS = ["S", "T", "Q", "Q", "S", "S", "D"];
const never = () => () => {};

// P2-P7: the lesson the person entered from the path (lesson-entry.ts). Its cards and exercises are the onboarding's
// (ChapterView), with the lives the API gave it; at the end P7 shows what it gave and opens its caixa. The tab keeps the
// lives left and the result, so a reload gives back neither the lives nor a lesson to finish again.
export function PathLesson({ wallet }: { wallet: Wallet }) {
  const router = useRouter();
  const { busy, failed, attempt } = useAttempt();
  const [done, setDone] = useState<Finished | null>(null);
  // null on the server and while hydrating; "" when the tab holds no lesson.
  const raw = useSyncExternalStore(never, enteredLesson, () => null);
  const entry = useMemo(() => (raw ? readEntry(raw) : null), [raw]);
  // Nothing was entered (a typed address, a new tab): the path is where a lesson starts.
  useEffect(() => {
    if (raw !== null && !entry) router.replace("/app/caminho");
  }, [raw, entry, router]);
  if (!entry) return <Loading />;

  const { disciplineId, topic, lesson } = entry;
  const finished = done ?? entry.finished;
  const back = () => {
    // The book's last chapter, done for the first time (a replay gives no caixa): the path celebrates the book's end.
    if (finished?.result.chapterDone && finished.result.caixaId !== null && entry.number === entry.total) markBookDone(disciplineId);
    leaveLesson();
    // Next keeps this page hidden for the next lesson (Activity): it must not open on this one's result.
    setDone(null);
    router.push("/app/caminho");
  };
  if (finished)
    return <LessonDone entry={entry} finished={finished} onNext={back} />;
  return (
    <ChapterView
      chapter={{
        discipline: { id: disciplineId, name: entry.discipline },
        topic: { index: topic, text: entry.text, total: entry.total },
        lessonTitles: [],
        cards: lesson.cards,
        exercises: lesson.exercises,
      }}
      caption={
        lesson.title
          ? `Lição ${lesson.index} de ${lesson.total} · ${lesson.title}`
          : `Arandu explica · capítulo ${entry.number} · lição ${lesson.index} de ${lesson.total}`
      }
      busy={busy}
      failed={failed}
      lives={{
        count: lesson.lives,
        left: entry.left,
        onLeft: (left) => keepLesson({ left }),
        wallet,
        goOn: () => continueLesson(disciplineId, topic, lesson.index),
      }}
      onClose={back}
      onDone={(_, missed, livesLost) =>
        attempt(async () => {
          const saved = await finishLesson(
            disciplineId,
            topic,
            lesson.index,
            missed.flatMap((i) => {
              const exercise = lesson.exercises[i];
              return exercise
                ? [{ topic: exercise.topic, index: exercise.index }]
                : [];
            }),
            livesLost,
          );
          const now = { ...saved, caixa: null };
          keepLesson({ finished: now });
          setDone(now);
        })
      }
    />
  );
}

type Finished = {
  result: LessonResult;
  home: Home;
  caixa: CaixaContents | null;
};

// P7: the lesson is done, with what it gave, its caixa to open and the week's ratinhos. The way on shows once the caixa
// is open: an unopened caixa is never left behind (finishing the lesson again gives none).
function LessonDone({
  entry,
  finished,
  onNext,
}: {
  entry: LessonEntry;
  finished: Finished;
  onNext: () => void;
}) {
  const { result, home } = finished;
  const { busy, failed, attempt } = useAttempt();
  const [caixa, setCaixa] = useState(finished.caixa);
  /** What the caixa held, from the moment it opens until its opening has shown it; then it becomes `caixa`. */
  const [opening, setOpening] = useState<CaixaContents | null>(null);
  // An achievement or an opened caixa surprises him first; then he jumps for joy.
  const [mood, setMood] = useState<"surprised" | "hop">(
    result.achievements.length > 0 ? "surprised" : "hop",
  );
  useEffect(() => {
    if (mood !== "surprised") return;
    const id = setTimeout(() => setMood("hop"), 1400);
    return () => clearTimeout(id);
  }, [mood]);
  const sabedoria = result.sabedoria + (caixa?.sabedoria ?? 0);
  const caixaId = caixa ? null : result.caixaId;
  const open = (id: number) =>
    !busy &&
    !opening &&
    attempt(async () => {
      const opened = await openCaixa(id);
      keepLesson({ finished: { ...finished, caixa: opened } });
      setOpening(opened);
    });

  // Once its prizes have shown, the opened caixa stays where it was, and a tap anywhere goes on along the path.
  const shown = opening !== null && caixa !== null;

  return (
    <main className={styles.screen} onClick={shown ? onNext : undefined}>
      {/* P7: what the lesson was and what it gave on top, its caixa in the middle, Arandu at the bottom over the button. */}
      <div className={`${styles.body} ${c.done}`}>
        <p className={p.label}>
          Capítulo {entry.number} de {entry.total} · lição {entry.lesson.index}{" "}
          de {entry.lesson.total}
        </p>
        <h1>
          {result.chapterDone ? "Capítulo concluído!" : "Lição concluída!"}
        </h1>
        {entry.lesson.title ? (
          <p className={p.lessonTitle}>{entry.lesson.title}</p>
        ) : (
          <p className={p.meta}>{entry.text}</p>
        )}
        {result.caixaId === null && sabedoria === 0 ? (
          <p className={p.meta}>
            Você já tinha ganhado os prêmios desta lição.
          </p>
        ) : (
          <ul className={c.prizes}>
            {sabedoria > 0 && (
              <li>
                <Image
                  src="/img/props/books.webp"
                  alt=""
                  width={40}
                  height={40}
                />
                <strong>+{sabedoria}</strong> de sabedoria
              </li>
            )}
            {caixa && caixa.peixinhos > 0 && (
              <li>
                <Image
                  src="/img/props/fish.webp"
                  alt=""
                  width={40}
                  height={40}
                />
                <strong>+{caixa.peixinhos}</strong> peixinhos
              </li>
            )}
            {caixa && caixa.currency > 0 && (
              <li>
                <Patinha />
                <strong>+{caixa.currency}</strong> {patinhaWord(caixa.currency)}
              </li>
            )}
          </ul>
        )}
        {caixa && (caixa.marcador || caixa.roomItem) && (
          <p className={p.meta}>
            {[
              caixa.marcador && "Um marcador de página",
              caixa.roomItem && `Para o seu quarto: ${caixa.roomItem}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {caixaId !== null || opening ? (
          // The caixa is its own button: a tap (or Enter) opens it. The scene's own tap is left unused, so one tap opens it once.
          <button
            type="button"
            className={c.doneCaixa}
            disabled={busy || (!!opening && !shown)}
            onClick={() => (caixaId === null ? undefined : open(caixaId))}
            aria-label={
              shown ? "Continuar o caminho" : "Abrir a caixa da lição"
            }
          >
            <CaixaOpening
              tier="caixa_comum"
              contents={opening}
              onShown={() => {
                setCaixa(opening);
                setMood("surprised");
              }}
              onTap={() => undefined}
              label={opening ? "A caixa da lição, aberta" : "A caixa da lição"}
              className={c.caixaOpening}
            />
          </button>
        ) : (
          <div className={c.doneCaixa} />
        )}
        {caixaId !== null && !opening && (
          <p className={p.meta}>
            {busy ? "Abrindo…" : "Toca na caixa pra abrir"}
          </p>
        )}
        {shown && <p className={p.meta}>Toca na tela pra continuar</p>}
        {failed && (
          <p className={styles.error} role="alert">
            Não consegui abrir a caixa agora. Tenta de novo?
          </p>
        )}
        <div
          className={p.week}
          aria-label={`Sua semana: ${home.week.studied} ${home.week.studied === 1 ? "dia" : "dias"} de estudo`}
        >
          {home.week.days.map((day, i) => (
            <span
              key={day.date}
              className={p.day}
              data-on={day.studied || undefined}
              aria-hidden="true"
            >
              <Image
                src="/img/props/mouse.webp"
                alt=""
                width={34}
                height={22}
              />
              {DAYS[i]}
            </span>
          ))}
        </div>
        <Cat
          mood={mood}
          size={120}
          label="Arandu pulando de alegria"
          className={c.doneCat}
        />
      </div>
      {caixaId === null && (
        <footer className={`${styles.foot} ${styles.last}`}>
          {/* Once the caixa has shown, the screen's own tap carries this one too. */}
          <MainButton onClick={shown ? undefined : onNext}>
            Continuar o caminho
          </MainButton>
        </footer>
      )}
    </main>
  );
}
