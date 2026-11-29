import type { AchievementCode, Home, League, Me, Summary } from "@arandu/contracts";
import Image from "next/image";
import { mine } from "@/app-shell/api";
import { signOut } from "@/auth/actions";
import { Shelf } from "@/ui/shelf";
import { catOf } from "./cats";
import { ProfileEditor } from "./profile-editor";
import styles from "./voce.module.css";

/** Each achievement's 3D prop; its name, how it is earned and the progress come from GET /me/summary. */
const ART: Record<AchievementCode, string> = {
  primeiro_capitulo: "/img/props/paw.webp",
  nenhum_novelo_perdido: "/img/props/yarn.webp",
  semana_de_patinhas: "/img/props/paw.webp",
  primeiro_livro: "/img/props/book.webp",
  relampago: "/img/props/hourglass.webp",
  curiosidade_de_gato: "/img/props/fish.webp",
};

/**
 * Você, in its sheet over the bottom nav: the person's cat and nickname (editable), their numbers, the careers whose
 * first semester they tried, their finished books, achievements and the six leagues. `league` and `home` come from the
 * nav's own reads.
 */
export async function VoceView({ league, home }: { league: League; home: Home }) {
  const [summary, me] = await Promise.all([mine<Summary>("/me/summary"), mine<Me>("/auth/me")]);
  // The person's row is always among the league's rows: its nickname is the one the league shows.
  const nickname = league.rows.find((row) => row.you)?.nickname ?? "";
  const earned = summary.achievements.filter((a) => a.earnedAt).length;

  return (
    <div className={styles.voce}>
      <ProfileEditor cat={catOf(me.avatarUrl)} nickname={nickname} league={league.league} />

      <ul className={styles.nums} aria-label="Seus números">
        <li>
          <Image src="/img/props/book.webp" alt="" width={12} height={38} />
          <span>
            <b>{home.sabedoria.total}</b>
            <small>sabedoria</small>
          </span>
        </li>
        <li>
          <Image src="/img/props/paw.webp" alt="" width={34} height={33} />
          <span>
            <b>{home.week.studied}</b>
            <small>{home.week.studied === 1 ? "dia" : "dias"} na semana</small>
          </span>
        </li>
        <li>
          <Image src="/img/props/books.webp" alt="" width={38} height={30} />
          <span>
            <b>{summary.experiences.length}</b>
            <small>{summary.experiences.length === 1 ? "livro" : "livros"}</small>
          </span>
        </li>
      </ul>

      {summary.careers.length > 0 && (
        <section className={styles.sec}>
          <h3 className={styles.cap}>Carreiras</h3>
          {summary.careers.map((c) => (
            <article key={c.slug} className={styles.career} data-got={c.done === c.total || undefined}>
              <header>
                <b>{c.name}</b>
                <small>{c.done === c.total ? "1º semestre completo" : `${c.done} de ${c.total} matérias`}</small>
              </header>
              <div className={styles.spines} aria-hidden>
                {Array.from({ length: c.total }, (_, i) => (
                  <i key={i} data-on={i < c.done || undefined} />
                ))}
              </div>
            </article>
          ))}
        </section>
      )}

      <section className={styles.sec}>
        <h3 className={styles.cap}>Livros terminados</h3>
        {summary.experiences.length > 0 ? (
          <Shelf titles={summary.experiences.map((e) => e.discipline.name)} mark={-1} />
        ) : (
          <p className={styles.hint}>Os livros que você terminar ficam aqui.</p>
        )}
      </section>

      <section className={styles.sec}>
        <h3 className={styles.cap}>
          Conquistas · {earned} de {summary.achievements.length}
        </h3>
        <ul className={styles.ach}>
          {summary.achievements.map((a) => (
            <li key={a.code} data-off={!a.earnedAt || undefined}>
              <span>
                <Image src={ART[a.code]} alt="" width={38} height={38} />
              </span>
              <b>{a.name}</b>
              <small>{a.description}</small>
              {!a.earnedAt && (
                <em>
                  {a.progress} de {a.goal}
                  <span className="sr-only">, ainda não</span>
                </em>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.sec}>
        <h3 className={styles.cap}>As ligas</h3>
        <ol className={styles.ladder} aria-label="As seis ligas">
          {league.leagues.map((l) => (
            <li key={l.id} aria-current={l.id === league.league.id || undefined}>
              <Image src={`/img/leagues/${l.id}.webp`} alt="" width={48} height={48} />
              <span>{l.name}</span>
            </li>
          ))}
        </ol>
        <p className={styles.hint}>Sua liga é a faixa da sua sabedoria: chegou no número de uma liga, você sobe pra ela.</p>
      </section>

      <form action={signOut} className={styles.out}>
        <button type="submit">Sair da conta</button>
      </form>
    </div>
  );
}
