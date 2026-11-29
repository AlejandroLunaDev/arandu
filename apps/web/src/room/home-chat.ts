// Arandu's greeting as the person comes into the app, held by the tab: asked once per tab, so a reload shows the same
// one instead of asking the API again. He says it once: a walk to the path and back finds him past it.

const KEY = "arandu:greeting";
let kept = "";
const listeners = new Set<() => void>();

/** The greeting as stored, "" when there is none: the same string between reads, for useSyncExternalStore. */
export const readGreeting = () => {
  try {
    return (kept ||= sessionStorage.getItem(KEY) ?? "");
  } catch {
    return kept;
  }
};

let said = false;
/** Whether he already said it on this page load (said once a Quarto that showed it is left). */
export const greetingSaid = () => said;
export const sayGreeting = () => void (said = true);

export const watchGreeting = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function keepGreeting(text: string) {
  kept = text;
  try {
    sessionStorage.setItem(KEY, kept);
  } catch {
    // No storage (private mode, quota): the tab's copy holds it until a reload.
  }
  listeners.forEach((listener) => listener());
}
