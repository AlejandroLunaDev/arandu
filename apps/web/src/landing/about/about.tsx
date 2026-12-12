import "server-only";
import type { OwnBook } from "@arandu/contracts";
import Image from "next/image";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { isOwnBook, safeUrl } from "../book/book-data";
import { GITHUB_URL } from "../links";
import styles from "./about.module.css";

/**
 * Arandu's own books, the same the room's "Solução" and "Produto" open, kept an hour. A public GET the browser makes
 * too, so it needs only the API's address, not the server's secrets. It throws on failure, so a failure is never cached.
 */
async function fetchOwnBook(book: OwnBook["book"]): Promise<OwnBook> {
  "use cache";
  cacheLife("hours");
  const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!api) throw new Error("NEXT_PUBLIC_API_URL is not set");
  const response = await fetch(`${api}/books/own/${book}`);
  if (!response.ok)
    throw new Error(`/books/own/${book} answered ${response.status}`);
  const body: unknown = await response.json();
  if (!isOwnBook(body))
    throw new Error(`/books/own/${book} answered an unexpected shape`);
  return body;
}

const ownBook = (book: OwnBook["book"]) => fetchOwnBook(book).catch(() => null);

type Shot = { src: string; alt: string; title: string; text: string };

// Real screens of the app, recorded (the README's): the journey, then what brings a person back.
const JOURNEY: Shot[] = [
  {
    src: "/img/app/conhecer.webp",
    alt: "O Arandu conversa com uma pessoa nova: ela responde do seu jeito e ele pergunta o que a prende",
    title: "A conversa",
    text: "O Arandu conversa com você, do seu jeito, escrevendo ou falando.",
  },
  {
    src: "/img/app/opcoes.webp",
    alt: "O gato vai até a Biblioteca, onde as matérias do 1º semestre de Jornalismo são livros numa estante",
    title: "A Biblioteca",
    text: "Cada curso abre com as matérias do primeiro semestre, tiradas da grade da própria universidade.",
  },
  {
    src: "/img/app/experimentar.webp",
    alt: "O Caminho: uma torre de gato com os capítulos de uma matéria",
    title: "O Caminho",
    text: "Capítulos curtos de uma matéria de verdade, no Caminho. Depois, a decisão é sua: continuar, experimentar outro curso ou voltar a um que já testou.",
  },
];
const RETURN: Shot[] = [
  {
    src: "/img/app/sonho.webp",
    alt: "Um toque na almofada do sofá e o Arandu dorme; no sonho dele, uma conversa de verdade",
    title: "Conversar no sonho",
    text: "Um toque na almofada e o Arandu dorme: no sonho dele, vocês conversam. Ele lembra do que você contou.",
  },
  {
    src: "/img/app/loja.webp",
    alt: "A Loja: a oferta da semana, caixas e itens comprados com peixinhos e patinhas",
    title: "A Loja",
    text: "Peixinhos e patinhas viram caixas surpresa e itens para o Arandu.",
  },
  {
    src: "/img/app/liga.webp",
    alt: "A Liga Calouro: a tabela, com o gato de cada participante",
    title: "A Liga",
    text: "Quem aprende ganha sabedoria e sobe de liga.",
  },
];

/** A row of phone screens, each with what it shows; `ordered` when they are the steps of one journey. */
function Screens({
  id,
  title,
  shots,
  ordered = false,
}: {
  id: string;
  title: string;
  shots: Shot[];
  ordered?: boolean;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <section aria-labelledby={`${id}-title`} className={styles.page}>
      <h2 id={`${id}-title`} className="type-h2">
        {title}
      </h2>
      <List className={styles.shots}>
        {shots.map((shot) => (
          <li key={shot.src} className={styles.shot}>
            <Image
              className={styles.screen}
              src={shot.src}
              alt={shot.alt}
              width={360}
              height={779}
            />
            <h3 className="type-h3">{shot.title}</h3>
            <p className="type-body text-pretty text-text-muted">{shot.text}</p>
          </li>
        ))}
      </List>
    </section>
  );
}

// Ideas the solution book's "Como o Arandu resolve" shares with another part of this page, where each is told in full:
// trying a career ("Experimentar um pedaço da carreira"), sources ("Com fonte."), the pause ("Uma pausa para
// decidir.") and who it is for (the opening). On this page each is said once.
const SAID_ELSEWHERE = new Set([
  "Experimentar antes de escolher.",
  "Informação com fonte.",
  "Para qualquer momento da vida.",
  "Pausas para decidir com calma.",
]);

/** A book's pages as text: each fact with its source, linked when it has a page. */
function Pages({ pages }: { pages: OwnBook["pages"] }) {
  return pages.map((page) => (
    <article key={page.title} className={styles.page}>
      <h2 className="type-h2">{page.title}</h2>
      <div className={styles.facts}>
        {page.facts.map((fact) => {
          const url = safeUrl(fact.source?.url);
          return (
            <div key={fact.text} className={styles.fact}>
              {fact.figure && <h3 className="type-h3">{fact.figure}</h3>}
              <p className="type-body text-pretty text-text-muted">
                {fact.text}
              </p>
              {fact.source && (
                <p className={`${styles.source} type-small`}>
                  {url ? (
                    <>
                      Fonte:{" "}
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        {fact.source.label}
                      </a>
                    </>
                  ) : (
                    `Fonte: ${fact.source.label}`
                  )}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </article>
  ));
}

/** The page's foot: the app, the code and the privacy page. */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <nav
        aria-label="Rodapé"
        className={`${styles.column} ${styles.footerLinks} type-small`}
      >
        <Link href="/app">Usar o app</Link>
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
          Código no GitHub
        </a>
        <Link href="/privacidade">Privacidade</Link>
      </nav>
    </footer>
  );
}

// The room's books as plain text under it: what Arandu is, the problem and the product, each fact with its source,
// for whoever reads the page without opening the books (search engines, AI assistants, a screen reader).
export async function About() {
  const [solucao, produto] = await Promise.all([
    ownBook("solucao"),
    ownBook("produto"),
  ]);
  // The product book opens with what Arandu is: it is this section's opening, not a page of its own.
  const [what, ...rest] = produto?.pages ?? [];
  // How it works is how Arandu solves the problem: its steps join that page, which keeps only what they do not say.
  const how = rest.find((page) => page.title === "Como funciona");
  const solves = (solucao?.pages ?? []).map((page) =>
    how && page.title === "Como o Arandu resolve"
      ? {
          ...page,
          facts: [
            ...how.facts,
            ...page.facts.filter(
              (fact) => !fact.figure || !SAID_ELSEWHERE.has(fact.figure),
            ),
          ],
        }
      : page,
  );
  const merged = solves.some((page, i) => page !== solucao?.pages[i]);
  const product = merged ? rest.filter((page) => page !== how) : rest;
  return (
    <section aria-labelledby="about-title" className={styles.about}>
      <div className={styles.column}>
        <div className={styles.intro}>
          <h2 id="about-title" className="type-h1">
            O que é o Arandu
          </h2>
          {what?.facts.map((fact, i) => (
            <p
              key={fact.text}
              className={`text-pretty ${i ? "type-body text-text-muted" : "type-body-lg"}`}
            >
              {fact.text}
            </p>
          )) ?? (
            <p className="type-body-lg text-pretty">
              O Arandu é um app de orientação vocacional com inteligência
              artificial para qualquer pessoa no Brasil que esteja escolhendo um
              curso superior. Um gato preto e curioso conversa com você, entende
              do que você gosta e te deixa experimentar matérias reais do
              primeiro semestre de um curso antes de escolher, com dados reais e
              com a fonte.
            </p>
          )}
          <p className="type-body-lg text-pretty">
            Hoje, os dados cobrem universidades do estado de São Paulo.
          </p>
          <p className="type-body text-pretty text-text-muted">
            Finalista do Hack Brasil 2026, na trilha Acesso à educação, com o
            código aberto no GitHub.
          </p>
          <div className={styles.actions}>
            <Link className="ar-btn ar-btn--primary" href="/app">
              Experimentar agora, sem cadastro
            </Link>
            <a
              className="ar-btn ar-btn--secondary"
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver o código no GitHub
            </a>
          </div>
        </div>
        {/* The problem, then the app working, then the product, then what brings a person back. */}
        <Pages pages={solves} />
        <Screens
          id="experimentar"
          title="O app funcionando"
          shots={JOURNEY}
          ordered
        />
        <Pages pages={product} />
        <Screens id="voltar" title="Dá vontade de voltar" shots={RETURN} />
        <figure className={styles.leagues}>
          <Image
            src="/img/app/ligas.webp"
            alt="O Arandu em cada uma das seis ligas, de Calouro a Sábio, cada vez mais bem vestido"
            width={960}
            height={160}
          />
          <figcaption className="type-body text-text-muted">
            Calouro, Veterano, Monitor, Mestre, Filósofo e Sábio: o Arandu se
            veste melhor a cada liga.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
