import type { AchievementCode, Home, League, Me, Summary } from "@arandu/contracts";
import Image from "next/image";
import { mine } from "@/app-shell/api";
import { signOut } from "@/auth/actions";
import { Shelf } from "@/ui/shelf";
import { catOf } from "./cats";
import { ProfileEditor } from "./profile-editor";
import styles from "./voce.module.css";

/** The six achievements, in the order they tend to come, each with its 3D prop. */
const ACHIEVEMENTS: { code: AchievementCode; name: string; art: string }[] = [
  { code: "primeiro_capitulo", name: "Primeiro capítulo", art: "/img/props/paw.webp" },
  { code: "nenhum_novelo_perdido", name: "Nenhum novelo perdido", art: "/img/props/yarn.webp" },
  { code: "semana_de_patinhas", name: "Semana de patinhas", art: "/img/props/paw.webp" },
  { code: "primeiro_livro", name: "Primeiro livro", art: "/img/props/book.webp" },
  { code: "relampago", name: "Relâmpago", art: "/img/props/hourglass.webp" },
  { code: "curiosidade_de_gato", name: "Curiosidade de gato", art: "/img/props/fish.webp" },
];

/**
 * Você, in its sheet over the bottom nav: the person's cat and nickname (editable), their numbers, the careers whose
 * first semester they tried, their finished books, achievements and the six leagues. `league` and `home` come from the
 * nav's own reads.
 */
export async function VoceView({ league, home }: { league: League; home: Home }) {
  const [summary, me] = await Promise.all([mine<Summary>("/me/summary"), mine<Me>("/auth/me")]);
  // The person's row is always among the league's rows: its nickname is the one the league shows.
  const nickname = league.rows.find((row) => row.you)?.nickname ?? "";
  const earned = new Set(summary.achievements.filter((a) => a.earnedAt).map((a) => a.code));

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
          Conquistas · {earned.size} de {ACHIEVEMENTS.length}
        </h3>
        <ul className={styles.ach}>
          {ACHIEVEMENTS.map((a) => (
            <li key={a.code} data-off={!earned.has(a.code) || undefined}>
              <span>
                <Image src={a.art} alt="" width={38} height={38} />
              </span>
              {a.name}
              {!earned.has(a.code) && <span className="sr-only">, ainda não</span>}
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
