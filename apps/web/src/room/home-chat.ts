// Arandu's greeting as the person comes into the app, held by the page load: asked once, said once (a walk to the path
// and back finds him past it). Never stored past the page: it is one person's, and the next one to come in on this
// device starts over (onboarding forgets it; a Google sign-in reloads the page).

let kept = "";
let asked = false;
let said = false;
const listeners = new Set<() => void>();

/** The greeting, "" while there is none: the same string between reads, for useSyncExternalStore. */
export const readGreeting = () => kept;

/** True the first time on this page load: the one call that asks the API for it. */
export const askGreeting = () => !asked && (asked = true);

/** Whether he already said it on this page load (said once a Quarto that showed it is left). */
export const greetingSaid = () => said;
export const sayGreeting = () => void (said = true);

export const watchGreeting = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function keepGreeting(text: string) {
  kept = text;
  listeners.forEach((listener) => listener());
}

/** A new person is coming in: what was asked and said for the last one goes. */
export function forgetGreeting() {
  kept = "";
  asked = false;
  said = false;
}
