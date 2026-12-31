import Link from "next/link";
import { loadCatalog } from "@/lib/content";
import { resolveProviders } from "@/lib/providers";
import { ensureIndex } from "@/lib/rag/ingest";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [courses, index] = await Promise.all([loadCatalog(), ensureIndex()]);
  const providers = resolveProviders();
  return (
    <>
      <p className="eyebrow">academy.modularium.io</p>
      <h1>Lernen, nachfragen, Stoff wiederholen.</h1>
      <p className="lead">
        Die Modularium Academy bündelt Kurse zu B2B-Software, KI-Automatisierung, Produktdaten und
        White-Label-Konfiguratoren. Der Sprachassistent antwortet auf Deutsch und nur aus den Lektionen.
      </p>
      <p>
        <span className="badge">Beispielinhalte</span> Die ersten Kurse sind klar als Beispiel gekennzeichnet
        und können durch eigene Markdown-Lektionen ersetzt werden.
      </p>
      <div className="row">
        <Link className="btn" href="/kurse">
          Kurse öffnen
        </Link>
        <Link className="btn secondary" href="/assistent">
          Assistent starten
        </Link>
      </div>
      <section className="grid" style={{ marginTop: 28 }}>
        {courses.map((course) => (
          <article className="card" key={course.slug}>
            {course.example ? <span className="badge">Beispielinhalt</span> : null}
            <h2>{course.title}</h2>
            <p>{course.summary}</p>
            <Link href={`/kurse/${course.slug}`}>Kurs öffnen</Link>
          </article>
        ))}
      </section>
      <p className="note" style={{ marginTop: 24 }}>
        Index: {index.lessons} Lektionen, {index.chunks} Abschnitte.
        {providers.mockMode ? " Sprachmodell und Embeddings laufen ohne Schlüssel im Beispielmodus." : ""}
      </p>
    </>
  );
}
