"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { leagueOf } from "@/landing/stage/cat-url";
import { FrameCredits } from "@/landing/stage/stage";
import stage from "@/landing/stage/stage.module.css";
import { Loading } from "@/ui/loading";
import styles from "./room.module.css";

// The rooms that have been up once in this page's life, or that he is walking to: only a room's first entry shows the
// loading, as walking in he covers it.
const shown = new Set<string>();

// One of the app's 3D rooms: the landing's stage (run-stage) with one room, "quarto" or "estudo" (rooms.ts), on an anchor along the
// bottom of the space between the top line and the ways on. The scene bounds its physics (data-pin: its top is the
// ceiling; data-sides: its sides are the walls) and, on a wide screen, the canvas is cut to its column. three.js loads
// in its own chunk, after the page is up.

/** Starts the path's downloads, so the tower is up when Arandu has walked off to it. */
export const warmTower = () => {
  const room = document.querySelector("[data-room]");
  import("@/caminho/tower-scene")
    .then(({ preloadTower }) => preloadTower(room && leagueOf(room)))
    .catch((error: unknown) => console.error("The path's tower could not preload", error));
};

/** Starts the study's downloads (Sophia; the rest the Quarto already has) while he walks off to it: no loading there. */
export const warmStudy = () => {
  shown.add("estudo");
  fetch("/models/sophia.glb").catch((error: unknown) => console.error("The study could not preload", error));
};

/**
 * `room`: which one. `hello`: what Arandu says once he sits (the Quarto's greeting). `subjects`: for the study, its shelf's books and the one the person is on (rooms.ts
 * estudoRoom), read once when the stage starts. `children`: what lies over the room (the Quarto's open book).
 */
export function RoomStage({
  room = "quarto",
  hello,
  subjects,
  children,
}: {
  room?: "quarto" | "estudo";
  hello?: string;
  subjects?: { list: { id: number; name: string }[]; current: number | null; done: number[] };
  children?: ReactNode;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [first] = useState(() => !shown.has(room));

  useEffect(() => {
    const el = host.current;
    const box = scene.current;
    if (!el || !box) return;
    const cut = () => {
      // The column, not the scene: the scene sits inside the room's padding, and the room must reach the column's sides.
      const r = (box.closest("main") ?? box).getBoundingClientRect();
      el.style.setProperty("--cut-left", `${r.left}px`);
      el.style.setProperty("--cut-right", `${innerWidth - r.right}px`);
    };
    cut();
    const watcher = new ResizeObserver(cut);
    watcher.observe(document.body);
    let stop: (() => void) | null = null;
    let cancelled = false;
    import("@/landing/stage/run-stage")
      .then(({ runStage }) => {
        if (cancelled) return;
        stop = runStage(el);
        shown.add(room);
      })
      .catch((error: unknown) => console.error("The 3D room could not load", error));
    return () => {
      cancelled = true;
      watcher.disconnect();
      stop?.();
    };
    // The stage starts once per room; it reads the anchor's data then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={scene} data-scene data-pin data-sides className={styles.scene}>
      <span
        data-room={room}
        data-subjects={subjects && JSON.stringify(subjects.list)}
        data-current={subjects?.current ?? undefined}
        data-done={subjects && JSON.stringify(subjects.done)}
        className={styles.anchor}
      />
      {first && (
        <div className={styles.wait}>
          <Loading />
        </div>
      )}
      <div ref={host} className={`${stage.stage} ${styles.cut}`} aria-hidden="true">
        {/* His bubble, as on the landing, for his greeting and what he says on his way out only (data-quiet: none of
            its own lines). */}
        <p data-say data-quiet data-hello={hello} className={`${stage.say} type-small`} />
      </div>
      <FrameCredits />
      {children}
    </div>
  );
}
