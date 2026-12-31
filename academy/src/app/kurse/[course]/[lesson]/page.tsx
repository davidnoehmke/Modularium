import Link from "next/link";
import { notFound } from "next/navigation";
import { AssistantPanel } from "@/components/AssistantPanel";
import { getCourse, getLesson } from "@/lib/content";
import { renderMarkdown } from "@/lib/markdown";
import { resolveProviders } from "@/lib/providers";

export const dynamic = "force-dynamic";

function lessonBody(markdown: string, title: string): string {
  const lines = markdown.split("\n");
  if (lines[0]?.replace(/^#\s+/, "").trim() === title) {
    return lines.slice(1).join("\n").trim();
  }
  return markdown;
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ course: string; lesson: string }>;
}) {
  const { course: courseSlug, lesson: lessonSlug } = await params;
  const [course, lesson] = await Promise.all([getCourse(courseSlug), getLesson(courseSlug, lessonSlug)]);
  if (!course || !lesson) notFound();
  const providers = resolveProviders();
  return (
    <>
      <p className="eyebrow">
        <Link href={`/kurse/${course.slug}`}>{course.title}</Link> · {lesson.moduleTitle}
      </p>
      {lesson.example ? <span className="badge">Beispielinhalt</span> : null}
      <h1>{lesson.title}</h1>
      {lesson.summary ? <p className="lead">{lesson.summary}</p> : null}
      {lesson.video ? (
        <p>
          <iframe className="video" src={lesson.video} title={`Video zu ${lesson.title}`} allowFullScreen />
        </p>
      ) : null}
      <article
        className="prose panel"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(lessonBody(lesson.markdown, lesson.title)) }}
      />
      {lesson.downloads.length > 0 ? (
        <section className="panel" style={{ marginTop: 16 }}>
          <h2>Material</h2>
          <ul>
            {lesson.downloads.map((item) => (
              <li key={item.file}>
                <a href={item.file}>{item.title}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div style={{ marginTop: 24 }}>
        <AssistantPanel
          courseSlug={course.slug}
          lessonSlug={lesson.lessonSlug}
          speechServer={providers.speechServerReady}
          mockMode={providers.mockMode}
        />
      </div>
    </>
  );
}
