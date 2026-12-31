import { requireLearner } from "@/lib/auth";
import { flattenLessons, loadCatalog } from "@/lib/content";
import { resolveProviders } from "@/lib/providers";
import { ensureIndex } from "@/lib/rag/ingest";
import { getMeta } from "@/lib/rag/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireLearner(request);
  if (identity instanceof Response) return identity;
  const index = await ensureIndex();
  const catalog = await loadCatalog();
  return Response.json(
    {
      providers: resolveProviders(),
      index,
      ingestedAt: await getMeta("ingested_at"),
      courses: catalog.length,
      lessons: flattenLessons(catalog).length,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
