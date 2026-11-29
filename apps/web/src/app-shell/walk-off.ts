"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Window event: the app is going to `href`. A 3D scene whose Arandu can walk off first claims it (preventDefault) and
 * calls `go` once he is out of sight; the nav marks `href` as current meanwhile.
 */
export const LEAVE_EVENT = "arandu:leave";
/** `side`: the screen side he walks off by, the side of the link that was tapped (its `data-walk`, right unless "left"). */
export type Leave = { href: string; say: string; go: () => void; side: "left" | "right" };
/**
 * Window event: the person tapped the "Chat" pillow on the Quarto's sofa. A 3D scene whose Arandu can doze off on his sofa claims it
 * (preventDefault) and calls `asleep` once his eyes are shut; the dream opens then.
 */
export const DREAM_EVENT = "arandu:dream";
export type Dream = { asleep: () => void };
/** Window event: the dream closed, and Arandu wakes on his sofa. */
export const WAKE_EVENT = "arandu:wake";
/** The longest his walk may hold the app back (ms). */
const LEAVE_MAX = 6000;
/** How long after a walk-off the next screen may still take him as walking in (ms). */
const ARRIVE_FOR = 10000;
let walked: { href: string; at: number; side: Leave["side"] } = { href: "", at: 0, side: "right" };
/**
 * The side Arandu comes in by, when he just walked off another screen towards `href`: the other side from the one he
 * left by, as on a walk from room to room. Once, so only that screen's first scene walks him in; null otherwise.
 */
export function walkedTo(href: string): Leave["side"] | null {
  if (walked.href !== href || performance.now() - walked.at >= ARRIVE_FOR) return null;
  walked.href = "";
  return walked.side === "left" ? "right" : "left";
}

/**
 * A tap on a link to `href` from this screen: instead of a loading screen, Arandu walks off it while `href` loads,
 * saying `say` so the person knows the app is on its way, and the app goes there once he is gone. Captured before Link
 * takes the tap.
 */
export function useWalkOff(href: string, say: string, warm?: () => void) {
  const router = useRouter();
  useEffect(() => {
    let going = false;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link || new URL(link.href).pathname !== href) return;
      e.preventDefault();
      e.stopPropagation();
      if (going) return;
      going = true;
      warm?.();
      walkOff(router, href, say, link.dataset.walk === "left" ? "left" : "right");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [href, say, router, warm]);
}

/** Arandu walks off this screen to `href`, saying `say`, as a tap on its link does; the app goes there once he is gone. */
export function walkOff(router: ReturnType<typeof useRouter>, href: string, say: string, side: Leave["side"]) {
  router.prefetch(href);
  const from = location.pathname;
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    // The person left this screen meanwhile (another tap took them on, or back): this walk leads nowhere now.
    if (location.pathname !== from) return;
    walked = { href, at: performance.now(), side };
    router.push(href);
  };
  const timer = setTimeout(go, LEAVE_MAX);
  // No scene took it (no WebGL, or not up yet): straight there.
  if (dispatchEvent(new CustomEvent<Leave>(LEAVE_EVENT, { detail: { href, say, go, side }, cancelable: true }))) go();
}
