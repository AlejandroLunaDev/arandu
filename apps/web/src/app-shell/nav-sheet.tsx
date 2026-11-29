"use client";

import { usePathname } from "next/navigation";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./nav-sheet.module.css";

// Pulled down further than this (CSS pixels), the sheet closes; less, it springs back.
const CLOSE_AT = 90;
// One sheet at a time: opening one closes the one that was open.
let shown: HTMLDialogElement | null = null;

type Props = {
  /** The place's button, styled by the bottom nav. */
  className?: string;
  /** Its thing from the 3D kit, a strip of renders (bottom-nav.module.css), over its name. */
  thing: string;
  label: string;
  /** The sheet's accessible name. */
  title: string;
  /** Something new in it, not seen yet: the button calls for attention. */
  glow?: boolean;
  /** More of the button's name, for screen readers. */
  extra?: ReactNode;
  /** The top of the sheet, under its handle: what pulls it down. */
  head?: ReactNode;
  /** Hears the sheet open and close. */
  onToggle?: (open: boolean) => void;
  children: ReactNode;
};

/**
 * A place of the bottom nav and its sheet, rising from behind the nav: hung off the nav's top edge at its width, it
 * slides up out of that edge and back down behind it. Not modal, so the nav stays over it and in reach: it closes with
 * Esc, a tap around it, its button again, "Fechar", pulled down by its top, another place opening, or going to another
 * screen.
 */
export function NavSheet({ className, thing, label, title, glow, extra, head, onToggle, children }: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const drag = useRef<number | null>(null);
  const pathname = usePathname();

  // Another screen: the sheet was this one's.
  useEffect(() => sheet.current?.close(), [pathname]);

  useEffect(() => {
    if (!open) return;
    // A modal dialog closes on Esc by itself; this one is not modal.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && sheet.current?.close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  const toggle = () => {
    const s = sheet.current;
    if (!s) return;
    if (s.open) return s.close();
    if (shown !== s) shown?.close();
    shown = s;
    s.show();
    setOpen(true);
    onToggle?.(true);
  };

  const grab = (e: PointerEvent<HTMLElement>) => {
    drag.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    sheet.current?.setAttribute("data-dragging", "");
  };
  const pull = (e: PointerEvent<HTMLElement>) => {
    if (drag.current === null) return;
    sheet.current?.style.setProperty("--drag", String(Math.max(0, e.clientY - drag.current)));
  };
  const release = (e: PointerEvent<HTMLElement>) => {
    const s = sheet.current;
    if (drag.current === null || !s) return;
    const pulled = e.type === "pointerup" && e.clientY - drag.current > CLOSE_AT;
    drag.current = null;
    // Closed first, so the spring back is never painted.
    if (pulled) s.close();
    s.removeAttribute("data-dragging");
    s.style.removeProperty("--drag");
  };

  return (
    <>
      <button
        type="button"
        className={className}
        data-new={glow || undefined}
        data-open={open || undefined}
        onClick={toggle}
      >
        <span data-thing={thing} />
        <b>{label}</b>
        {extra}
      </button>
      <dialog
        ref={sheet}
        className={styles.sheet}
        aria-label={title}
        onClose={() => {
          if (shown === sheet.current) shown = null;
          setOpen(false);
          onToggle?.(false);
        }}
        // A tap around the panel lands on the dialog itself: it closes, as Esc does.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className={styles.panel}>
          <div
            className={styles.grab}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <span className={styles.handle} aria-hidden />
            {head}
          </div>
          <div className={styles.body}>{children}</div>
          <form method="dialog">
            <button className={styles.close}>Fechar</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
