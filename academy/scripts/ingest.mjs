import { ingestContent } from "../src/lib/rag/ingest.ts";

const force = process.argv.includes("--force");
const result = await ingestContent(force);
console.log(
  `ingest: ${result.rebuilt ? "neu aufgebaut" : "unverändert"} · ${result.lessons} Lektionen · ${result.chunks} Abschnitte`,
);
