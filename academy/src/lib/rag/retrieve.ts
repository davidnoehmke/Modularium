import { cosine, embedQuery, lexicalScore } from "./embed";
import { loadChunks, type StoredChunk } from "./store";
import { ensureIndex } from "./ingest";

export type RetrievedChunk = StoredChunk & { score: number };

export type RetrieveOptions = {
  courseSlug?: string;
  lessonSlug?: string;
  limit?: number;
};

export async function retrieve(query: string, options: RetrieveOptions = {}): Promise<RetrievedChunk[]> {
  await ensureIndex();
  const chunks = await loadChunks();
  const vector = await embedQuery(query);
  const scored = chunks
    .filter((chunk) => (options.courseSlug ? chunk.courseSlug === options.courseSlug : true))
    .filter((chunk) => (options.lessonSlug ? chunk.lessonSlug === options.lessonSlug : true))
    .map((chunk) => {
      const semantic = cosine(vector, chunk.embedding);
      const lexical = lexicalScore(query, `${chunk.lessonTitle} ${chunk.heading} ${chunk.content}`);
      return { ...chunk, score: semantic * 0.55 + lexical * 0.45 };
    })
    .sort((a, b) => b.score - a.score);
  const limit = options.limit ?? 5;
  const top = scored.slice(0, limit);
  if (options.lessonSlug && top.length === 0) {
    return chunks
      .filter((chunk) => chunk.lessonSlug === options.lessonSlug)
      .slice(0, limit)
      .map((chunk) => ({ ...chunk, score: 0.2 }));
  }
  return top;
}
