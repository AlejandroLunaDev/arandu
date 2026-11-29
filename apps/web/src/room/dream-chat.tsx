"use client";

import type { Conversations, Source } from "@arandu/contracts";
import { useEffect, useRef, useState } from "react";
import { safeUrl } from "@/landing/book/book-data";
import { useReveal } from "@/ui/arandu-says";
import { Cat } from "@/ui/cat";
import { Composer } from "@/ui/composer";
import { useAttempt } from "@/ui/use-attempt";
import { forgetChats, pastConversations, talkHome } from "./actions";
import styles from "./dream.module.css";

type Line = { who: "arandu" | "you"; text: string; sources: Source[] };
type Chat = { sessionId: string | null; said: Line[] };
type Past = Conversations["conversations"][number];

const NEW: Chat = { sessionId: null, said: [] };
const day = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" });

// Arandu's dream (C2), where the person talks with him: a modal over the whole app, entered only from the "Chat"
// pillow on the Quarto's sofa. Every entry is a new chat; the side menu lists the past ones (the Quarto's, each by its
// first line) to open again, starts a new one, and deletes them all. The messages fill it; Arandu, small, sits by the
// newest, asleep, and sits up while he thinks. Waking him (a tap on him, or Escape) closes the dream.
export function DreamChat({ onWake }: { onWake: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [chat, setChat] = useState<Chat>(NEW);
  // The reply that came in while the dream is open: he types it, word by word; the lines from before stand as they are.
  const [fresh, setFresh] = useState(-1);
  const [menu, setMenu] = useState(false);
  const [chats, setChats] = useState<Past[] | null>(null);
  const [erasing, setErasing] = useState(false);
  const talk = useAttempt();
  const past = useAttempt();
  const erase = useAttempt();

  // Modal: the app behind is inert, Escape closes it; leaving the page drops it with the page.
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  // The newest line in sight: a new message, and his thinking pose under it. Braces: Chrome's scrollIntoView now
  // returns a promise, and an effect may return only its clean-up.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [chat, talk.busy]);
  // Asked to delete: the safe answer takes the focus.
  useEffect(() => {
    if (erasing) cancel.current?.focus();
  }, [erasing]);

  // The chat on screen, for a reply that comes back after the person moved to another one (or deleted them all).
  const shown = useRef(chat);
  useEffect(() => {
    shown.current = chat;
  }, [chat]);

  const send = (text: string) => {
    const asked: Chat = { ...chat, said: [...chat.said, { who: "you", text, sources: [] }] };
    setChat(asked);
    talk.attempt(async () => {
      const { sessionId, reply, sources } = await talkHome(text, asked.sessionId);
      if (shown.current !== asked) return;
      setChat({ sessionId, said: [...asked.said, { who: "arandu", text: reply, sources }] });
      setFresh(asked.said.length);
    });
  };
  // His greeting alone opens a home session too: only the chats the person said something in are theirs to see.
  const listChats = async () => {
    const { conversations } = await pastConversations();
    setChats(conversations.filter((c) => c.kind === "home" && c.messages.some((m) => m.role === "user")));
  };
  const openMenu = () => {
    setMenu(true);
    setErasing(false);
    past.attempt(listChats);
  };
  const start = (next: Chat) => {
    setChat(next);
    setFresh(-1);
    setMenu(false);
  };
  const reopen = (c: Past) =>
    start({
      sessionId: c.sessionId,
      said: c.messages.map((m) => ({ who: m.role === "user" ? "you" : "arandu", text: m.text, sources: [] })),
    });
  const forget = () =>
    erase.attempt(async () => {
      // It folds what he has not learned yet into his memory first: a couple of seconds. A chat written to meanwhile
      // can outlive it, so the list is asked again rather than emptied.
      await forgetChats();
      setErasing(false);
      setChat(NEW);
      setFresh(-1);
      await listChats();
    });

  return (
    <dialog
      ref={dialog}
      className={styles.dream}
      aria-label="Chat com o Arandu"
      onClose={onWake}
      onCancel={(e) => {
        // Escape closes the menu first, then wakes him.
        if (!menu) return;
        e.preventDefault();
        setMenu(false);
      }}
    >
      <header className={styles.bar}>
        <button type="button" className={styles.icon} aria-label="Suas conversas" aria-expanded={menu} onClick={openMenu}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>
      </header>

      <div className={styles.log} role="log">
        {chat.said.length === 0 && <p className={styles.lead}>Sobre o que você quer conversar?</p>}
        {chat.said.map((m, i) =>
          m.who === "you" ? (
            <p key={i} className={styles.you}>
              {m.text}
            </p>
          ) : (
            <His key={i} line={m} typed={i === fresh} />
          ),
        )}
        {talk.failed && (
          <p className={styles.when} role="alert">
            Não consegui responder agora. Manda de novo?
          </p>
        )}
        <div ref={end} />
      </div>

      {/* One Arandu for the whole talk, by the newest lines: a cat per message would start a 3D scene each. He sleeps
          (it is his dream) and sits up to think a reply; he is the way back: a tap wakes him on his sofa. */}
      <div className={styles.foot}>
        <button type="button" className={styles.wake} aria-label="Acordar o Arandu e voltar pro quarto" onClick={() => dialog.current?.close()}>
          <Cat mood={talk.busy ? "sit" : "sleep"} size={72} label="" className={styles.cat} />
          <span aria-hidden="true">Acordar</span>
        </button>
        <Composer placeholder="Mensagem" busy={talk.busy} onSend={send} echo={false} />
      </div>

      {menu && (
        <>
          <button type="button" className={styles.scrim} aria-label="Fechar conversas" tabIndex={-1} onClick={() => setMenu(false)} />
          <nav className={styles.menu} aria-label="Suas conversas">
            <button type="button" className={styles.new} onClick={() => start(NEW)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Nova conversa
            </button>
            <h2 className={styles.heading}>Conversas</h2>
            <ul className={styles.chats}>
              {chats?.map((c) => (
                <li key={c.sessionId ?? c.startedAt}>
                  <button
                    type="button"
                    className={styles.chat}
                    aria-current={c.sessionId !== null && c.sessionId === chat.sessionId ? "true" : undefined}
                    onClick={() => reopen(c)}
                  >
                    <span>{c.messages.find((m) => m.role === "user")?.text}</span>
                    <time dateTime={c.startedAt}>{day.format(new Date(c.startedAt))}</time>
                  </button>
                </li>
              ))}
            </ul>
            {past.busy && !chats && <p className={styles.note}>Carregando…</p>}
            {past.failed && <p className={styles.note}>Não consegui abrir suas conversas agora.</p>}
            {chats?.length === 0 && <p className={styles.note}>Nenhuma conversa ainda.</p>}

            {erasing ? (
              <section className={styles.ask} role="alertdialog" aria-labelledby="erase-title" aria-describedby="erase-text">
                <h3 id="erase-title">Apagar todas as conversas?</h3>
                <p id="erase-text">
                  Suas conversas com o Arandu somem e não dá pra recuperar. O que o Arandu aprendeu sobre você continua com
                  ele.
                </p>
                {erase.failed && <p role="alert">Não consegui apagar agora. Tenta de novo?</p>}
                <div>
                  <button ref={cancel} type="button" className={styles.keep} onClick={() => setErasing(false)}>
                    Cancelar
                  </button>
                  <button type="button" className={styles.erase} disabled={erase.busy} onClick={forget}>
                    {erase.busy ? "Apagando…" : "Apagar"}
                  </button>
                </div>
              </section>
            ) : (
              !!chats?.length && (
                <button type="button" className={styles.forget} onClick={() => setErasing(true)}>
                  Apagar conversas
                </button>
              )
            )}
          </nav>
        </>
      )}
    </dialog>
  );
}

/**
 * One of Arandu's lines, with the sources it rests on once it is all out. `typed`: he says it word by word, and his
 * bubble grows with the words (not laid out whole and filled in), the newest word kept in sight.
 */
function His({ line, typed }: { line: Line; typed: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const { shown, done } = useReveal(typed ? line.text : "");
  useEffect(() => {
    if (typed) box.current?.scrollIntoView({ block: "end" });
  }, [typed, shown]);
  return (
    <div ref={box} className={styles.his}>
      {typed ? (
        <p>
          <span className="sr-only">{shown > 0 && line.text}</span>
          <span aria-hidden="true">{line.text.split(" ").slice(0, shown).join(" ")}</span>
        </p>
      ) : (
        <p>{line.text}</p>
      )}
      {(!typed || done) &&
        line.sources.map((source) => {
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
  );
}
