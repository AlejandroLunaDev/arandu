"use client";

import type { BookProgress, PathSubject, Wallet } from "@arandu/contracts";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styles from "@/onboarding/onboarding.module.css";
import { MainButton } from "@/ui/main-button";
import { useAttempt } from "@/ui/use-attempt";
import { useWalkOff } from "@/app-shell/walk-off";
import { warmStudy } from "@/room/room-stage";
import { type LessonRefusal, startBook, startLesson } from "./actions";
import { enterLesson, takeBookDone } from "./lesson-entry";
import {
  type SpotState,
  chapterKey,
  lessonKey,
  specialKey,
  towerPlan,
} from "./tower-plan";
import type { TowerBook } from "./tower-scene";
import c from "./caminho.module.css";
import say from "@/landing/stage/stage.module.css";

/** The foot's spot (tower-scene.ts): with a next book, its chalkboard opens it. */
const END = "end";

type Run = Awaited<ReturnType<typeof import("./tower-scene").runTower>>;

const STATE = { done: "done", current: "open", locked: "locked" } as const;
const LESSON: Record<SpotState, string> = {
  done: "feita",
  open: "aberta",
  locked: "fechada",
};
const CHAPTER: Record<SpotState, string> = {
  done: "feito",
  open: "atual",
  locked: "fechado",
};
const REFUSED: Record<LessonRefusal, string> = {
  not_enough_peixinhos: "Faltam peixinhos para esta lição. Nada foi gasto.",
  lesson_locked: "Esta lição ainda está fechada.",
};

/**
 * P1: the book's path as a 3D cat tower (tower-scene.ts). Each chapter is a house and each lesson a spot, with a sign
 * that opens it; the page's scroll goes down the tower. The same path is a list of buttons, one group per
 * storey, for the keyboard and screen readers, and what is seen if the 3D cannot start. What the person picks shows in a
 * card at the bottom, and an open lesson is entered from there, for its peixinhos. The ways on are the bottom nav's
 * signpost. Once the book is done, the foot's chalkboard names the semester's next book, and a tap on it opens it.
 */
export function Tower({
  book,
  titles,
  wallet,
  career,
  next: after,
}: {
  book: BookProgress;
  /** Each chapter's lesson titles, by chapter; empty when unknown. */
  titles: string[][];
  wallet: Wallet;
  career: string | null;
  /** The semester's next book, once this one is done. */
  next: PathSubject | null;
}) {
  const router = useRouter();
  const { busy, failed, attempt } = useAttempt();
  const opening = useAttempt();
  /** Opens the next book: read by the scene's tap on the foot's chalkboard, which started with an older render. */
  const openNext = useRef<(() => void) | null>(null);
  /** The pick as the scene's taps see it: the scene started with an older render. */
  const pickedNow = useRef<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const pop = useRef<HTMLElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const run = useRef<Run | null>(null);
  // Back to the Quarto he climbs the path to the roof and leaps off to the left, the way he came in; to the study, off
  // to the right. From the book's foot he walks off along the floor instead.
  useWalkOff("/app", "Voltando pro quarto!");
  useWalkOff("/app/catalogo", "Vou pra estante!", warmStudy);
  /** The pick came from the list: the card takes the focus, so it is read out and its button is next. */
  const fromList = useRef(false);
  /** The book was just done (path-lesson.tsx): its end is celebrated once, by the first scene that starts. */
  const celebrating = useRef<boolean | null>(null);

  const total = book.chapters.length;
  /** Every chapter is done: the book's end is reached. */
  const done = total > 0 && book.chapters.every((chapter) => chapter.state === "done");
  const chapters = book.chapters.map((chapter) => ({
    text: chapter.text,
    state: STATE[chapter.state],
    lessons: [1, 2, 3].map(
      (n): SpotState =>
        chapter.lessons.find((lesson) => lesson.index === n)?.state ?? "locked",
    ),
  }));
  // The next lesson of the chapter the person is on: picked to begin with.
  const current = chapters.findIndex((chapter) => chapter.state === "open");
  const next = chapters[current]?.lessons.indexOf("open") ?? -1;
  const at = next < 0 ? null : lessonKey(current, next + 1);

  const [picked, setPicked] = useState(at);
  const [plain, setPlain] = useState(false);
  const [refused, setRefused] = useState<LessonRefusal | null>(null);
  /** The lesson whose 3D book has opened before the camera: its pages lie over it. */
  const [openKey, setOpenKey] = useState<string | null>(null);
  /** Começar was pressed: the page zooms in as the lesson loads. */
  const [zoom, setZoom] = useState(false);
  const input = JSON.stringify({
    seed: book.discipline.id,
    chapters,
    at,
    career,
    next: after?.name ?? null,
  } satisfies TowerBook);
  useEffect(() => {
    const [b, s, t] = [box.current, stage.current, track.current];
    if (!b || !s || !t) return;
    let cancelled = false;
    const parsed = JSON.parse(input) as TowerBook;
    celebrating.current ??= takeBookDone(parsed.seed);
    const celebrate = celebrating.current;
    import("./tower-scene")
      .then(({ runTower }) =>
        runTower(
          { box: b, stage: s, track: t },
          parsed,
          (key) => {
            // The next book's board: the first tap brings it to the camera, the second opens the book.
            if (key === END && pickedNow.current === END) return openNext.current?.();
            setRefused(null);
            setPicked(key);
            // Also here: the lesson picked to begin with is picked again, which the effect on `picked` never sees.
            run.current?.open(key && /l\d$/.test(key) ? key : null);
          },
          setOpenKey,
          celebrate,
        ),
      )
      .then((r) => {
        if (cancelled) return r.stop();
        run.current = r;
        celebrating.current = false;
        // Next keeps this page hidden while a lesson runs (Activity) and starts a new scene on the way back: the book
        // the last one had open, and its zoom into the lesson, went with it. The pick stays: picking opens a book.
        setOpenKey(null);
        setZoom(false);
      })
      .catch((error: unknown) => {
        console.error("The 3D tower could not load", error);
        if (!cancelled) setPlain(true);
      });
    return () => {
      cancelled = true;
      run.current?.stop();
      run.current = null;
    };
  }, [input]);

  // The open book's pages take the focus, so they are read out and Escape shuts them; a tap anywhere off them shuts it.
  useEffect(() => {
    if (!openKey) return;
    pages.current?.focus();
    const away = (e: PointerEvent) => {
      if (!pages.current?.contains(e.target as Node)) setPicked(null);
    };
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [openKey]);

  useEffect(() => {
    openNext.current = after
      ? () =>
          opening.attempt(async () => {
            await startBook(after.disciplineId);
            router.refresh();
          })
      : null;
  });

  useEffect(() => {
    pickedNow.current = picked;
    run.current?.select(picked);
    // A lesson's book opens when it is picked; anything else shuts it.
    run.current?.open(picked && /l\d$/.test(picked) ? picked : null);
    if (fromList.current) pop.current?.focus();
    fromList.current = false;
  }, [picked]);

  const spot = (key: string, label: string) => (
    <button
      key={key}
      type="button"
      className={plain ? c.plain : "sr-only"}
      aria-pressed={picked === key}
      onFocus={(e) =>
        e.currentTarget.closest("li")?.scrollIntoView({ block: "start" })
      }
      onClick={() => {
        fromList.current = true;
        setRefused(null);
        setPicked(key);
      }}
    >
      {label}
    </button>
  );

  // What the card says about the pick: a chapter (c3), one of its lessons (c3l2) or a special lesson (s4).
  const [, kind, index, lesson] =
    /^([cs])(\d+)(?:l(\d))?$/.exec(picked ?? "") ?? [];
  const i = Number(index);
  const chapter = book.chapters[i];
  const state = chapters[i];
  const n = Number(lesson);
  const lessonTitle = lesson ? titles[i]?.[n - 1] : undefined;
  const lessonState = lesson ? state?.lessons[n - 1] : undefined;
  const closed =
    state?.state === "locked"
      ? `Abre quando você terminar o capítulo ${i}.`
      : "Abre depois das lições 1 e 2.";
  // Practice (a done lesson, or any lesson of a finished chapter) is free (#150).
  const free = lessonState === "done" || state?.state === "done";
  // The day's gift comes with the first lesson entered, so it counts toward the price.
  const short =
    !free && wallet.peixinhos + wallet.dailyGift < wallet.lessonPrice;

  const start = () =>
    attempt(async () => {
      if (!chapter) return;
      setRefused(null);
      const entered = await startLesson(book.discipline.id, chapter.index, n);
      if ("refused" in entered) {
        setZoom(false);
        setRefused(entered.refused);
        router.refresh();
        return;
      }
      enterLesson({
        disciplineId: book.discipline.id,
        discipline: book.discipline.name,
        topic: chapter.index,
        number: i + 1,
        text: chapter.text,
        total,
        lesson: entered,
      });
      router.push("/app/capitulo");
    });

  // A lesson's notes and its way in: on its open book's right page, or in the card without 3D.
  const entry = (
    <>
      {lessonState === "locked" && <p className={c.note}>{closed}</p>}
      {lessonState === "done" && (
        <p className={c.note}>
          Lição feita. Refazer é grátis, mas não dá os prêmios de novo.
        </p>
      )}
      {lessonState && lessonState !== "locked" && (
        <>
          {short && (
            <p className={c.note}>
              Você tem {wallet.peixinhos} peixinhos e a lição pede{" "}
              {wallet.lessonPrice}. Amanhã o Arandu traz mais.
            </p>
          )}
          {(refused || failed) && (
            <p className={styles.error} role="alert">
              {refused
                ? REFUSED[refused]
                : "Não consegui abrir a lição agora. Tenta de novo?"}
            </p>
          )}
          <MainButton
            disabled={busy || short}
            onClick={() => {
              setZoom(true);
              start();
            }}
          >
            {busy
              ? "Abrindo…"
              : lessonState === "done"
                ? "Fazer de novo"
                : "Começar"}
            {!free && (
              <>
                {" "}
                · {wallet.lessonPrice}
                <Image
                  className={c.fish}
                  src="/img/props/fish.webp"
                  alt="peixinhos"
                  width={22}
                  height={22}
                />
              </>
            )}
          </MainButton>
        </>
      )}
    </>
  );
  /** With 3D a lesson opens as a book, its pages over it; the card is for chapters, the special lesson and no 3D. */
  const openable = !!lesson && !plain && state?.state !== "locked";

  return (
    <div ref={box} className={c.tower} data-plain={plain || undefined}>
      <div
        ref={stage}
        className={c.stage}
        data-zoom={(zoom && !failed) || undefined}
      >
        {/* What Arandu says on his way back to the Quarto. */}
        <p data-say aria-live="polite" className={`${say.say} type-small`} />
        {picked === END && !opening.busy && !opening.failed && (
          <p role="status" data-on className={`${say.say} type-small`}>
            Toca de novo na lousa pra abrir
          </p>
        )}
        {(opening.busy || opening.failed) && (
          <p role={opening.failed ? "alert" : "status"} data-on className={`${say.say} type-small`}>
            {opening.failed ? "Não consegui abrir o próximo livro. Toca de novo?" : `Abrindo ${after?.name ?? "o próximo livro"}…`}
          </p>
        )}
        {openable && chapter && openKey === picked && (
          <div
            className={c.pages}
            role="dialog"
            aria-label={`Capítulo ${i + 1}, lição ${n}${lessonTitle ? `: ${lessonTitle}` : ""}`}
            tabIndex={-1}
            ref={pages}
            onKeyDown={(e) => e.key === "Escape" && setPicked(null)}
          >
            <section className={c.page}>
              <p className={c.cap} data-amber>
                Capítulo {i + 1} de {total} · lição {n} de 3
              </p>
              {lessonTitle && <h2 className={c.pageTitle}>{lessonTitle}</h2>}
              <p className={c.pageText}>{chapter.text}</p>
            </section>
            <section className={c.page}>{entry}</section>
          </div>
        )}
      </div>
      <ol ref={track} className={c.bays} aria-label="Caminho da matéria">
        {towerPlan(total).map((storey, b) => (
          <li key={b} className={c.bay}>
            {/* A chapter's chalkboard storey only shows its name: its chapter's button is the next storey's. */}
            {"title" in storey ? null : "end" in storey && after && done ? (
              <button type="button" className={plain ? c.plain : "sr-only"} disabled={opening.busy} onClick={() => openNext.current?.()}>
                Próximo livro: {after.name}
              </button>
            ) : "end" in storey ? (
              // The foot's chalkboard, for the keyboard and screen readers, and without 3D.
              <p className={plain ? c.note : "sr-only"}>
                {done
                  ? "Parabéns! Você concluiu a experiência Arandu."
                  : "Fim do livro."}
              </p>
            ) : "special" in storey ? (
              spot(specialKey(storey.special), "Lição especial, em breve")
            ) : (
              [
                spot(
                  chapterKey(storey.chapter),
                  `Capítulo ${storey.chapter + 1}: ${book.chapters[storey.chapter]?.text ?? ""}, ${CHAPTER[chapters[storey.chapter]?.state ?? "locked"]}`,
                ),
                ...[1, 2, 3].map((l) =>
                  spot(
                    lessonKey(storey.chapter, l),
                    `Capítulo ${storey.chapter + 1}, lição ${l}, ${LESSON[chapters[storey.chapter]?.lessons[l - 1] ?? "locked"]}`,
                  ),
                ),
              ]
            )}
          </li>
        ))}
      </ol>
      {kind && !openable && (
        <section
          ref={pop}
          tabIndex={-1}
          className={c.pop}
          aria-live="polite"
          aria-label="Sua escolha no caminho"
        >
          {kind === "s" ? (
            <>
              <p className={c.cap} data-amber>
                Lição especial
              </p>
              <p className={c.popTitle}>Uma lição diferente, que vale mais.</p>
              <p className={c.note}>Em breve.</p>
            </>
          ) : (
            chapter &&
            state && (
              <>
                <p className={c.cap} data-amber>
                  Capítulo {i + 1} de {total}
                  {lesson && ` · lição ${n} de 3`}
                </p>
                {/* A lesson's card is only its way in: what it is about is the first thing its open book shows. */}
                {!lesson && <p className={c.popTitle}>{chapter.text}</p>}
                {!lesson && (
                  <p className={c.note}>
                    {state.state === "done"
                      ? "Capítulo feito."
                      : state.state === "locked"
                        ? closed
                        : `${state.lessons.filter((s) => s === "done").length} de 3 lições feitas.`}
                  </p>
                )}
                {!openable && entry}
              </>
            )
          )}
        </section>
      )}
    </div>
  );
}
