import Link from "next/link";
import { loadCatalog } from "@/lib/content";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const courses = await loadCatalog();
  return (
    <>
      <p className="eyebrow">Katalog</p>
      <h1>Kurse</h1>
      <p className="lead">Jeder Kurs besteht aus Modulen und Lektionen. Beispielkurse sind markiert.</p>
      <div className="grid">
        {courses.map((course) => (
          <article className="card" key={course.slug}>
            {course.example ? <span className="badge">Beispielinhalt</span> : null}
            <h2>{course.title}</h2>
            <p>{course.summary}</p>
            <p className="note">{course.audience}</p>
            <Link className="btn" href={`/kurse/${course.slug}`}>
              Zum Kurs
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
