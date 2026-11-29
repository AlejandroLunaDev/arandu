"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useWalkOff } from "@/app-shell/walk-off";
import { SUBJECT_EVENT, type TappedSubject } from "@/landing/book/book-data";
import { saveJourney } from "@/onboarding/actions";
import p from "@/onboarding/path.module.css";
import room from "@/room/room.module.css";
import { RoomStage, warmTower } from "@/room/room-stage";
import { MainButton } from "@/ui/main-button";
import { useAttempt } from "@/ui/use-attempt";
import c from "./caminho.module.css";

/**
 * The catalog: Arandu's study (rooms.ts estudoRoom), its shelf holding the first semester's subjects as books, the one
 * the person is on with a pompom hanging under it, the ones done stamped "Concluído". A tap on a book holds it up, shut, and shows its
 * subject at the bottom; a second tap on it, or "Começar", makes it the path's subject and opens its caminho. The list
 * under the room is the same choice for screen readers.
 */
export function Estante({
  course,
  subjects,
  current,
  done,
}: {
  course: string;
  subjects: { id: number; name: string }[];
  current: number | null;
  /** The subjects whose every chapter is done. */
  done: number[];
}) {
  const router = useRouter();
  const { busy, failed, attempt } = useAttempt();
  const [picked, setPicked] = useState<TappedSubject>(null);
  // Back to the Quarto (the nav), he walks off first, as from the path.
  useWalkOff("/app", "Voltando pro quarto!");
  useWalkOff("/app/caminho", "Tô indo pro caminho!", warmTower);

  const start = (id: number) => {
    if (busy) return;
    if (id === current) return router.push("/app/caminho");
    attempt(async () => {
      await saveJourney({ disciplineId: id });
      router.push("/app/caminho");
    });
  };
  // The listener is added once; it starts through the latest render's start.
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });

  useEffect(() => {
    const onSubject = (e: Event) => {
      const subject = (e as CustomEvent<TappedSubject>).detail;
      if (subject?.pick) startRef.current(subject.id);
      else setPicked(subject);
    };
    addEventListener(SUBJECT_EVENT, onSubject);
    return () => removeEventListener(SUBJECT_EVENT, onSubject);
  }, []);

  return (
    <main className={`${room.room} ${c.estante}`}>
      <header>
        <p className={p.label}>{course} · 1º semestre</p>
        <h1>Qual matéria você quer viver?</h1>
      </header>
      <RoomStage room="estudo" subjects={{ list: subjects, current, done }} />
      <ul className="sr-only">
        {subjects.map((subject) => (
          <li key={subject.id}>
            <button type="button" onClick={() => start(subject.id)}>
              {subject.id === current
                ? `Continuar ${subject.name}`
                : `Começar ${subject.name}`}
              {done.includes(subject.id) && ", concluída"}
            </button>
          </li>
        ))}
      </ul>
      <footer className={c.estantePick} aria-live="polite">
        {picked ? (
          <>
            <p className={c.estanteName}>{picked.name}</p>
            {failed && (
              <p className={c.estanteError} role="alert">
                Não consegui abrir essa matéria agora. Tenta de novo?
              </p>
            )}
            <MainButton disabled={busy} onClick={() => start(picked.id)}>
              {picked.id === current ? "Continuar" : done.includes(picked.id) ? "Rever" : "Começar"}
            </MainButton>
          </>
        ) : null}
      </footer>
    </main>
  );
}
