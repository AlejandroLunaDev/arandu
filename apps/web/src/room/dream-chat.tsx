"use client";

import type { Conversations } from "@arandu/contracts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { safeUrl } from "@/landing/book/book-data";
import { Cat } from "@/ui/cat";
import { Composer } from "@/ui/composer";
import { useAttempt } from "@/ui/use-attempt";
import { pastConversations, talkHome } from "./actions";
import { type HomeChat, keepChat, parseChat, readChat, watchChat } from "./home-chat";
import styles from "./dream.module.css";

const EMPTY: HomeChat = { sessionId: null, said: [] };
const KINDS: Record<Conversations["conversations"][number]["kind"], string> = {
  onboarding: "Quando a gente se conheceu",
  career: "Sobre uma carreira",
  choosing: "Escolhendo a carreira",
  home: "No quarto",
  card: "Sobre um card",
};
const day = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" });

// Arandu's dream (C2), where the person talks with him: a modal over the whole app, entered only from the Quarto's
// moon. The messages fill it; Arandu, small, sits by the newest, and while he thinks he looks down (no dots). It goes
// on with the Quarto's greeting's session, so his greeting is its first line. Closing it (back, Escape) wakes him.
export function DreamChat({ onWake }: { onWake: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const stored = useSyncExternalStore(watchChat, readChat, () => "");
  const chat = parseChat(stored) ?? EMPTY;
  const talk = useAttempt();
  const past = useAttempt();
  const [history, setHistory] = useState<Conversations["conversations"] | null>(null);

  // Modal: the app behind is inert, Escape closes it; leaving the page drops it with the page.
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  // The newest line in sight: a new message, and his thinking pose under it.
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [stored, talk.busy, history]);

  const send = (text: string) => {
    const asked: HomeChat = { ...chat, said: [...chat.said, { who: "you", text, sources: [] }] };
    keepChat(asked);
    talk.attempt(async () => {
      const { sessionId, reply, sources } = await talkHome(text, asked.sessionId);
      keepChat({ sessionId, said: [...asked.said, { who: "arandu", text: reply, sources }] });
    });
  };
  const openHistory = () =>
    past.attempt(async () => {
      setHistory((await pastConversations()).conversations);
    });

  return (
    <dialog ref={dialog} className={styles.dream} aria-label="Chat com o Arandu" onClose={onWake}>
      <header className={styles.bar}>
        <button type="button" className={styles.icon} aria-label="Acordar: voltar pro quarto" onClick={() => (history ? setHistory(null) : dialog.current?.close())}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <svg className={styles.crest} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15.5 3.2a8.8 8.8 0 1 0 5.3 13.9A7.2 7.2 0 1 1 15.5 3.2z" />
        </svg>
        {!history && (
          <button type="button" className={styles.icon} aria-label="Suas conversas" disabled={past.busy} onClick={openHistory}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />
              <path d="M12 8v4l3 2" />
            </svg>
          </button>
        )}
      </header>

      {history ? (
        <div className={styles.log}>
          <h2 className={styles.when}>Suas conversas</h2>
          {history.length === 0 && <p className={styles.when}>Ainda não tem nada aqui.</p>}
          {history.map((c) => (
            <section key={`${c.kind}-${c.startedAt}`} className={styles.past}>
              <h3 className={styles.when}>
                {day.format(new Date(c.startedAt))} · {KINDS[c.kind]}
              </h3>
              {c.messages.map((m, i) => (
                <p key={i} className={m.role === "user" ? styles.you : styles.his}>
                  {m.text}
                </p>
              ))}
            </section>
          ))}
          <div ref={end} />
        </div>
      ) : (
        <div className={styles.log} role="log">
          {chat.said.map((m, i) =>
            m.who === "you" ? (
              <p key={i} className={styles.you}>
                {m.text}
              </p>
            ) : (
              <div key={i} className={styles.his}>
                <p>{m.text}</p>
                {m.sources.map((source) => {
                  const url = safeUrl(source.url);
                  return (
                    url && (
                      <a key={url} className={styles.source} href={url} target="_blank" rel="noreferrer">
                        {source.label}
                      </a>
                    )
                  );
                })}
              </div>
            ),
          )}
          {talk.failed && (
            <p className={styles.when} role="alert">
              Não consegui responder agora. Manda de novo?
            </p>
          )}
          {past.failed && (
            <p className={styles.when} role="alert">
              Não consegui abrir suas conversas agora.
            </p>
          )}
          <div ref={end} />
        </div>
      )}

      {/* One Arandu for the whole talk, by the newest lines: a cat per message would start a 3D scene each. */}
      <Cat mood={talk.busy ? "read" : "sit"} size={72} label={talk.busy ? "Arandu pensando" : "Arandu"} className={styles.cat} />
      {!history && <Composer placeholder="Mensagem" busy={talk.busy} onSend={send} echo={false} />}
    </dialog>
  );
}
