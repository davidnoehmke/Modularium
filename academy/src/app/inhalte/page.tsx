import { flattenLessons, loadCatalog } from "@/lib/content";
import { resolveProviders } from "@/lib/providers";
import { ensureIndex } from "@/lib/rag/ingest";
import { ReindexButton } from "@/components/ReindexButton";

export const dynamic = "force-dynamic";

export default async function ContentPage() {
  const [courses, index] = await Promise.all([loadCatalog(), ensureIndex()]);
  const providers = resolveProviders();
  const lessons = flattenLessons(courses);
  return (
    <>
      <p className="eyebrow">Redaktion</p>
      <h1>Inhalte pflegen</h1>
      <p className="lead">
        Neue Kurse liegen als Markdown unter <code>academy/content/courses</code>. Nach einer Änderung den
        Index neu aufbauen, damit der Assistent die neuen Stellen findet.
      </p>
      <section className="panel">
        <h2>Index</h2>
        <p>
          {index.lessons} Lektionen, {index.chunks} Abschnitte.
          Embeddings: {providers.embeddings}. Sprachmodell: {providers.llm}. Sprache: {providers.speech}.
        </p>
        <ReindexButton />
      </section>
      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Vorhandene Lektionen</h2>
        <ul>
          {lessons.map((lesson) => (
            <li key={lesson.sourcePath}>
              {lesson.courseTitle} · {lesson.title}
              <br />
              <code>{lesson.sourcePath}</code>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
