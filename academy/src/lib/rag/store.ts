import { sql } from "../db";
import type { Chunk } from "./chunk";

export type StoredChunk = Chunk & { embedding: number[] };

type ChunkRow = {
  id: string;
  course_slug: string;
  course_title: string;
  module_slug: string;
  module_title: string;
  lesson_slug: string;
  lesson_title: string;
  heading: string | null;
  content: string;
  embedding: number[] | string;
  source_path: string;
  example: boolean;
};

function parseEmbedding(value: number[] | string): number[] {
  if (Array.isArray(value)) return value;
  return JSON.parse(value) as number[];
}

export async function getMeta(key: string): Promise<string | null> {
  const rows = await sql<{ value: string }>("select value from rag_meta where key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await sql(
    `insert into rag_meta(key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, value],
  );
}

export async function replaceChunks(chunks: StoredChunk[]): Promise<void> {
  await sql("delete from rag_chunks");
  for (const chunk of chunks) {
    await sql(
      `insert into rag_chunks(
        id, course_slug, course_title, module_slug, module_title,
        lesson_slug, lesson_title, heading, content, embedding, source_path, example
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12)`,
      [
        chunk.id,
        chunk.courseSlug,
        chunk.courseTitle,
        chunk.moduleSlug,
        chunk.moduleTitle,
        chunk.lessonSlug,
        chunk.lessonTitle,
        chunk.heading,
        chunk.content,
        JSON.stringify(chunk.embedding),
        chunk.sourcePath,
        chunk.example,
      ],
    );
  }
}

export async function loadChunks(): Promise<StoredChunk[]> {
  const rows = await sql<ChunkRow>("select * from rag_chunks");
  return rows.map((row) => ({
    id: row.id,
    courseSlug: row.course_slug,
    courseTitle: row.course_title,
    moduleSlug: row.module_slug,
    moduleTitle: row.module_title,
    lessonSlug: row.lesson_slug,
    lessonTitle: row.lesson_title,
    heading: row.heading ?? "",
    content: row.content,
    embedding: parseEmbedding(row.embedding),
    sourcePath: row.source_path,
    example: row.example,
  }));
}

export async function chunkCount(): Promise<number> {
  const rows = await sql<{ count: string | number }>("select count(*)::int as count from rag_chunks");
  return Number(rows[0]?.count ?? 0);
}
