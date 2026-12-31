import assert from "node:assert/strict";
import test from "node:test";
import { flattenLessons, loadCatalog } from "../src/lib/content.ts";
import { renderMarkdown } from "../src/lib/markdown.ts";
import { chunkLesson } from "../src/lib/rag/chunk.ts";
import { cosine, lexicalScore, mockEmbed } from "../src/lib/rag/embed.ts";
import { answerQuestion } from "../src/lib/assistant.ts";
import { ingestContent } from "../src/lib/rag/ingest.ts";
import { retrieve } from "../src/lib/rag/retrieve.ts";

test("Katalog enthält zwei gekennzeichnete Beispielkurse", async () => {
  const courses = await loadCatalog();
  assert.equal(courses.length, 2);
  assert.ok(courses.every((course) => course.example));
  const lessons = flattenLessons(courses);
  assert.ok(lessons.length >= 8);
  assert.ok(lessons.every((lesson) => lesson.example && lesson.text.length > 80));
});

test("Markdown wird escaped und Links bleiben begrenzt", () => {
  const html = renderMarkdown('Hallo <script>alert(1)</script> und [x](javascript:alert(1)) sowie [ok](/kurse)');
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("javascript:"), false);
  assert.match(html, /href="\/kurse"/);
});

test("Chunking behält Lektionsbezug", async () => {
  const lesson = flattenLessons(await loadCatalog())[0];
  const chunks = chunkLesson(lesson);
  assert.ok(chunks.length >= 1);
  assert.equal(chunks[0].lessonSlug, lesson.lessonSlug);
  assert.equal(chunks[0].courseSlug, lesson.courseSlug);
});

test("Mock-Embeddings finden thematisch passende Abschnitte", async () => {
  const query = mockEmbed("Room Studio Pilotlizenz 30 Tage 20 Artikel");
  const close = mockEmbed("Die Room-Studio-Pilotlizenz läuft 30 Tage und umfasst bis zu 20 Artikel.");
  const far = mockEmbed("Gewicht in Gramm oder Kilogramm normalisieren.");
  assert.ok(cosine(query, close) > cosine(query, far));
  assert.ok(lexicalScore("White Label Shop", "White Label heißt Anpassung an den Markenauftritt.") > 0.3);
});

test("Ingestion und Retrieval zitieren die Room-Studio-Lektion", async () => {
  const ingested = await ingestContent(true);
  assert.ok(ingested.chunks > 0);
  const hits = await retrieve("Wie lange läuft die Room-Studio-Pilotlizenz und wie viele Artikel sind enthalten?");
  assert.ok(hits.length > 0);
  assert.equal(hits[0].lessonSlug, "room-studio-pilot");
  const answer = await answerQuestion({
    message: "Wie lange läuft die Room-Studio-Pilotlizenz?",
  });
  assert.match(answer.answer, /Room-Studio|30 Tage|Lektion/i);
  assert.ok(answer.citations.some((citation) => citation.lessonSlug === "room-studio-pilot"));
});
