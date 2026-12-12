import "server-only";
import type { OwnBook } from "@arandu/contracts";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { publicApi } from "@/app-shell/api";
import { safeUrl } from "../book/book-data";
import { GITHUB_URL } from "../links";
import styles from "./about.module.css";

/** Arandu's own books, the same the room's "Solução" and "Produto" open: kept an hour, null when the API can't give one. */
async function ownBook(book: OwnBook["book"]): Promise<OwnBook | null> {
  "use cache";
  cacheLife("hours");
  return publicApi<OwnBook>(`/books/own/${book}`).catch(() => null);
}

// The room's books as plain text under it: what Arandu is, the problem and the product, each fact with its source,
// for whoever reads the page without opening the books (search engines, AI assistants, a screen reader).
export async function About() {
  const books = await Promise.all([ownBook("solucao"), ownBook("produto")]);
  const pages = books.flatMap((book) => book?.pages ?? []);
  return (
    <section aria-labelledby="about-title" className={styles.about}>
      <div className={styles.column}>
        <h2 id="about-title" className="type-h1">
          O que é o Arandu
        </h2>
        <p className="type-body-lg text-pretty">
          O Arandu é um app de orientação vocacional com inteligência artificial para qualquer pessoa no Brasil que esteja escolhendo um curso
          superior. Um gato preto e curioso conversa com você, entende do que você gosta e te deixa experimentar matérias reais do primeiro
          semestre de um curso antes de escolher, com dados reais e com a fonte.
        </p>
        <div className={styles.actions}>
          <Link className="ar-btn ar-btn--primary" href="/app">
            Experimentar agora, sem cadastro
          </Link>
          <a className="ar-btn ar-btn--secondary" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            Ver o código no GitHub
          </a>
        </div>
        {pages.map((page) => (
          <article key={page.title} className={styles.page}>
            <h2 className="type-h2">{page.title}</h2>
            {page.facts.map((fact) => {
              const url = safeUrl(fact.source?.url);
              return (
                <div key={fact.text} className={styles.fact}>
                  {fact.figure && <h3 className="type-h3">{fact.figure}</h3>}
                  <p className="type-body text-pretty text-text-muted">{fact.text}</p>
                  {fact.source && (
                    <p className="type-small text-text-muted">
                      Fonte:{" "}
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
                          {fact.source.label}
                        </a>
                      ) : (
                        fact.source.label
                      )}
                    </p>
                  )}
                </div>
              );
            })}
          </article>
        ))}
      </div>
    </section>
  );
}
