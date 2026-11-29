import type { Experience, Home, Journey } from "@arandu/contracts";
import Link from "next/link";
import { mine } from "@/app-shell/api";
import c from "@/caminho/caminho.module.css";
import { Estante } from "@/caminho/estante";
import { careerPaths } from "@/onboarding/catalog";

// The estante (the Quarto's Biblioteca): the first semester of the person's career as books on shelves. Picking one makes
// it the path's subject (PATCH /me/journey) and opens its caminho.
export default async function CatalogoPage() {
  const [home, journey, experiences] = await Promise.all([mine<Home>("/me"), mine<Journey>("/me/journey"), mine<Experience[]>("/me/experiences")]);
  const path = journey.professionSlug ? (await careerPaths(journey.professionSlug)).paths.find((p) => p.courseId === journey.courseId) : undefined;
  if (!path || path.subjects.length === 0)
    return (
      <main className={c.empty}>
        <h1>Sua estante enche quando você escolhe uma carreira</h1>
        <Link href="/app/onboarding">Escolher com o Arandu</Link>
      </main>
    );
  // Every book the person finished (GET /me/experiences), and the one they are on once its last lesson is done, before
  // its closing records it.
  const done = experiences.map((experience) => experience.discipline.id);
  if (home.current?.nextTopic === null) done.push(home.current.disciplineId);
  return (
    <Estante
      course={path.course}
      subjects={path.subjects.map((subject) => ({ id: subject.disciplineId, name: subject.name }))}
      current={home.current?.disciplineId ?? null}
      done={done}
    />
  );
}
