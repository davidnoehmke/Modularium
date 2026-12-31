import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";
import { contentRoot, SLUG } from "./paths";
import { plainText, safeVideoEmbed } from "./markdown";

export type Download = { title: string; file: string };

export type Lesson = {
  courseSlug: string;
  courseTitle: string;
  moduleSlug: string;
  moduleTitle: string;
  lessonSlug: string;
  title: string;
  summary: string;
  example: boolean;
  video: string | null;
  downloads: Download[];
  markdown: string;
  text: string;
  sourcePath: string;
  order: number;
};

export type Module = {
  slug: string;
  title: string;
  summary: string;
  order: number;
  lessons: Lesson[];
};

export type Course = {
  slug: string;
  title: string;
  summary: string;
  audience: string;
  example: boolean;
  modules: Module[];
};

function stripOrder(name: string): { order: number; slug: string } {
  const match = /^(\d+)-(.+)$/.exec(name);
  if (match) return { order: Number(match[1]), slug: match[2] };
  return { order: 999, slug: name };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asDownloads(value: unknown): Download[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const title = asString((item as { title?: unknown }).title);
    const file = asString((item as { file?: unknown }).file);
    if (!title || !/^\/downloads\/[a-z0-9][a-z0-9._-]*$/.test(file)) return [];
    return [{ title, file }];
  });
}

async function readMarkdown(path: string) {
  const raw = await readFile(path, "utf8");
  const parsed = matter(raw);
  return { data: parsed.data as Record<string, unknown>, markdown: parsed.content.trim() };
}

export async function loadCatalog(): Promise<Course[]> {
  const root = join(contentRoot(), "courses");
  const courseDirs = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && SLUG.test(entry.name))
    .map((entry) => entry.name)
    .sort();

  const courses: Course[] = [];
  for (const courseSlug of courseDirs) {
    const courseDir = join(root, courseSlug);
    const courseFile = join(courseDir, "course.md");
    if (!(await stat(courseFile).then(() => true).catch(() => false))) continue;
    const courseMeta = await readMarkdown(courseFile);
    const moduleDirs = (await readdir(courseDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    const modules: Module[] = [];
    for (const moduleDirName of moduleDirs) {
      const { order, slug: moduleSlug } = stripOrder(moduleDirName);
      if (!SLUG.test(moduleSlug)) continue;
      const moduleDir = join(courseDir, moduleDirName);
      const moduleFile = join(moduleDir, "module.md");
      const moduleMeta = (await stat(moduleFile).then(() => true).catch(() => false))
        ? await readMarkdown(moduleFile)
        : { data: {}, markdown: "" };
      const lessonFiles = (await readdir(moduleDir))
        .filter((name) => name.endsWith(".md") && name !== "module.md")
        .sort();
      const lessons: Lesson[] = [];
      for (const lessonFile of lessonFiles) {
        const base = lessonFile.replace(/\.md$/, "");
        const { order: lessonOrder, slug: lessonSlug } = stripOrder(base);
        if (!SLUG.test(lessonSlug)) continue;
        const sourcePath = join("content/courses", courseSlug, moduleDirName, lessonFile);
        const lessonMeta = await readMarkdown(join(moduleDir, lessonFile));
        lessons.push({
          courseSlug,
          courseTitle: asString(courseMeta.data.title, courseSlug),
          moduleSlug,
          moduleTitle: asString(moduleMeta.data.title, moduleSlug),
          lessonSlug,
          title: asString(lessonMeta.data.title, lessonSlug),
          summary: asString(lessonMeta.data.summary),
          example: Boolean(courseMeta.data.example ?? lessonMeta.data.example ?? true),
          video: safeVideoEmbed(asString(lessonMeta.data.video) || undefined),
          downloads: asDownloads(lessonMeta.data.downloads),
          markdown: lessonMeta.markdown,
          text: plainText(lessonMeta.markdown),
          sourcePath,
          order: lessonOrder,
        });
      }
      lessons.sort((a, b) => a.order - b.order || a.lessonSlug.localeCompare(b.lessonSlug));
      modules.push({
        slug: moduleSlug,
        title: asString(moduleMeta.data.title, moduleSlug),
        summary: asString(moduleMeta.data.summary, moduleMeta.markdown),
        order,
        lessons,
      });
    }
    modules.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
    courses.push({
      slug: courseSlug,
      title: asString(courseMeta.data.title, courseSlug),
      summary: asString(courseMeta.data.summary, courseMeta.markdown),
      audience: asString(courseMeta.data.audience, "Fach- und Führungskräfte"),
      example: Boolean(courseMeta.data.example ?? true),
      modules,
    });
  }
  return courses;
}

export async function getCourse(slug: string): Promise<Course | null> {
  if (!SLUG.test(slug)) return null;
  return (await loadCatalog()).find((course) => course.slug === slug) ?? null;
}

export async function getLesson(courseSlug: string, lessonSlug: string): Promise<Lesson | null> {
  const course = await getCourse(courseSlug);
  if (!course) return null;
  for (const courseModule of course.modules) {
    const lesson = courseModule.lessons.find((item) => item.lessonSlug === lessonSlug);
    if (lesson) return lesson;
  }
  return null;
}

export function lessonHref(lesson: Pick<Lesson, "courseSlug" | "lessonSlug">): string {
  return `/kurse/${lesson.courseSlug}/${lesson.lessonSlug}`;
}

export function flattenLessons(courses: Course[]): Lesson[] {
  return courses.flatMap((course) => course.modules.flatMap((courseModule) => courseModule.lessons));
}
