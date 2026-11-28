import type { Home, Journey } from "@arandu/contracts";
import Link from "next/link";
import { mine } from "@/app-shell/api";
import c from "@/caminho/caminho.module.css";
import { Estante } from "@/caminho/estante";
import { careerPaths } from "@/onboarding/catalog";

// The estante (the Quarto's Catálogo): the first semester of the person's career as books on shelves. Picking one makes
// it the path's subject (PATCH /me/journey) and opens its caminho.
export default async function CatalogoPage() {
  const [home, journey] = await Promise.all([mine<Home>("/me"), mine<Journey>("/me/journey")]);
  const path = journey.professionSlug ? (await careerPaths(journey.professionSlug)).paths.find((p) => p.courseId === journey.courseId) : undefined;
  if (!path || path.subjects.length === 0)
    return (
      <main className={c.empty}>
        <h1>Sua estante enche quando você escolhe uma carreira</h1>
        <Link href="/app/onboarding">Escolher com o Arandu</Link>
      </main>
    );
  return (
    <Estante
      course={path.course}
      subjects={path.subjects.map((subject) => ({ id: subject.disciplineId, name: subject.name }))}
      current={home.current?.disciplineId ?? null}
    />
  );
}
