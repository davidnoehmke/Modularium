import type { Lesson } from "../content";

export type Chunk = {
  id: string;
  courseSlug: string;
  courseTitle: string;
  moduleSlug: string;
  moduleTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  heading: string;
  content: string;
  sourcePath: string;
  example: boolean;
};

const MAX_CHARS = 700;
const OVERLAP = 120;

function splitLong(text: string): string[] {
  if (text.length <= MAX_CHARS) return [text];
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + MAX_CHARS);
    if (end < text.length) {
      const slice = text.slice(start, end);
      const breakAt = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("\n"), slice.lastIndexOf(" "));
      if (breakAt > MAX_CHARS * 0.5) end = start + breakAt + 1;
    }
    parts.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(0, end - OVERLAP);
  }
  return parts.filter(Boolean);
}

export function chunkLesson(lesson: Lesson): Chunk[] {
  const sections: { heading: string; body: string }[] = [];
  let heading = lesson.title;
  let body: string[] = [];
  for (const line of lesson.markdown.split("\n")) {
    const match = /^(#{1,3})\s+(.+)$/.exec(line);
    if (match) {
      if (body.join("\n").trim()) sections.push({ heading, body: body.join("\n").trim() });
      heading = match[2].trim();
      body = [];
      continue;
    }
    body.push(line);
  }
  if (body.join("\n").trim()) sections.push({ heading, body: body.join("\n").trim() });
  if (sections.length === 0) sections.push({ heading: lesson.title, body: lesson.text });

  const chunks: Chunk[] = [];
  let index = 0;
  for (const section of sections) {
    for (const part of splitLong(section.body)) {
      chunks.push({
        id: `${lesson.courseSlug}:${lesson.lessonSlug}:${index}`,
        courseSlug: lesson.courseSlug,
        courseTitle: lesson.courseTitle,
        moduleSlug: lesson.moduleSlug,
        moduleTitle: lesson.moduleTitle,
        lessonSlug: lesson.lessonSlug,
        lessonTitle: lesson.title,
        heading: section.heading,
        content: `${section.heading}\n${part}`.trim(),
        sourcePath: lesson.sourcePath,
        example: lesson.example,
      });
      index += 1;
    }
  }
  return chunks;
}
