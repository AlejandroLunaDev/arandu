"use client";

import type { CaixaContents } from "@arandu/contracts";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { CaixaTier } from "./caixa-scene";
import styles from "./ui.module.css";

export type { CaixaTier };

/** Each caixa's still render (blender/props/render.py), 240 px tall. */
export const CAIXA_ART: Record<CaixaTier, { src: string; width: number }> = {
  caixa_comum: { src: "/img/props/caixa-comum.webp", width: 233 },
  caixa_media: { src: "/img/props/caixa-media.webp", width: 233 },
  caixa_premium: { src: "/img/props/caixa-premium.webp", width: 274 },
};
export const isCaixaTier = (id: string): id is CaixaTier => id in CAIXA_ART;

type Run = Awaited<ReturnType<typeof import("./caixa-scene").runCaixa>>;

/**
 * A caixa, alive (caixa-scene.ts), filling the square its className sizes. Closed it shakes; tapping it calls onTap.
 * Once `contents` arrives it opens and its prizes come out, then onShown. While three.js loads the square is empty
 * and the caixa's drop is its arrival; without WebGL the still render shows and onShown follows the contents at once.
 */
export function CaixaOpening({
  tier,
  contents,
  onShown,
  onTap,
  label,
  className,
}: {
  tier: CaixaTier;
  contents: CaixaContents | null;
  onShown: () => void;
  onTap: () => void;
  label: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const run = useRef<Run | null>(null);
  const tap = useRef(onTap);
  const opened = useRef(false);
  const [state, setState] = useState<"loading" | "live" | "failed">("loading");

  useEffect(() => {
    tap.current = onTap;
  }, [onTap]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    import("./caixa-scene")
      .then(({ runCaixa }) => runCaixa(el, tier, () => !cancelled && setState("live"), () => tap.current()))
      .then((r) => {
        if (cancelled) r.stop();
        else run.current = r;
      })
      .catch((error: unknown) => {
        console.error("The 3D caixa could not load", error);
        if (!cancelled) setState("failed");
      });
    return () => {
      cancelled = true;
      run.current?.stop();
      run.current = null;
    };
    // The scene starts once per caixa; its opening goes through open() below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!contents || opened.current) return;
    if (state === "live" && run.current) {
      opened.current = true;
      run.current.open(contents, onShown);
    } else if (state === "failed") {
      opened.current = true;
      onShown();
    }
  }, [contents, state, onShown]);

  const art = CAIXA_ART[tier];
  return (
    <div ref={box} className={`${styles.cat} ${styles.caixa} ${className ?? ""}`} role="img" aria-label={label} data-live={state === "live" || undefined}>
      {/* Only without 3D: the still fills the square, bigger than the 3D caixa that drops in, so swapping them jumps. */}
      {state === "failed" && <Image src={art.src} alt="" width={art.width} height={240} priority />}
    </div>
  );
}
