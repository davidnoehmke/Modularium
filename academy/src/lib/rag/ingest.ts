import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { flattenLessons, loadCatalog } from "../content";
import { contentRoot } from "../paths";
import { resolveProviders } from "../providers";
import { chunkLesson } from "./chunk";
import { embedTexts } from "./embed";
import { chunkCount, getMeta, replaceChunks, setMeta } from "./store";

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.isFile() && entry.name.endsWith(".md")) files.push(path);
  }
  return files.sort();
}

export async function contentFingerprint(): Promise<string> {
  const files = await walk(join(contentRoot(), "courses"));
  const hash = createHash("sha256");
  hash.update(resolveProviders().embeddings);
  for (const file of files) {
    hash.update(file);
    hash.update(await readFile(file));
  }
  return hash.digest("hex");
}

export type IngestResult = {
  fingerprint: string;
  chunks: number;
  lessons: number;
  rebuilt: boolean;
};

const ingestLock = globalThis as unknown as { academyIngest?: Promise<IngestResult> };

export async function ingestContent(force = false): Promise<IngestResult> {
  if (ingestLock.academyIngest && !force) return ingestLock.academyIngest;
  const run = (async () => {
    const fingerprint = await contentFingerprint();
    const previous = await getMeta("content_fingerprint");
    const existing = await chunkCount();
    if (!force && previous === fingerprint && existing > 0) {
      const catalog = await loadCatalog();
      return {
        fingerprint,
        chunks: existing,
        lessons: flattenLessons(catalog).length,
        rebuilt: false,
      };
    }
    const catalog = await loadCatalog();
    const lessons = flattenLessons(catalog);
    const chunks = lessons.flatMap(chunkLesson);
    const embeddings = await embedTexts(chunks.map((chunk) => chunk.content));
    await replaceChunks(chunks.map((chunk, index) => ({ ...chunk, embedding: embeddings[index] })));
    await setMeta("content_fingerprint", fingerprint);
    await setMeta("ingested_at", new Date().toISOString());
    await setMeta("embedding_provider", resolveProviders().embeddings);
    return { fingerprint, chunks: chunks.length, lessons: lessons.length, rebuilt: true };
  })();
  ingestLock.academyIngest = run.finally(() => {
    ingestLock.academyIngest = undefined;
  });
  return run;
}

export async function ensureIndex(): Promise<IngestResult> {
  return ingestContent(false);
}
