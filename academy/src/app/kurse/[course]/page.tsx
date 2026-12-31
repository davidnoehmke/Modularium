import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourse } from "@/lib/content";

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ course: string }> }) {
  const { course: slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();
  return (
    <>
      <p className="eyebrow">Kurs</p>
      {course.example ? <span className="badge">Beispielinhalt</span> : null}
      <h1>{course.title}</h1>
      <p className="lead">{course.summary}</p>
      {course.modules.map((courseModule) => (
        <section className="panel" key={courseModule.slug} style={{ marginTop: 16 }}>
          <h2>{courseModule.title}</h2>
          <p>{courseModule.summary}</p>
          <ul className="lesson-list">
            {courseModule.lessons.map((lesson) => (
              <li key={lesson.lessonSlug}>
                <Link href={`/kurse/${course.slug}/${lesson.lessonSlug}`}>{lesson.title}</Link>
                {lesson.summary ? <p className="note">{lesson.summary}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
