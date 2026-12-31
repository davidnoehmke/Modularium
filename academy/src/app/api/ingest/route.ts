import { requireContentAdmin } from "@/lib/auth";
import { ingestContent } from "@/lib/rag/ingest";
import { allowRequest } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireContentAdmin(request);
  if (identity instanceof Response) return identity;
  if (!allowRequest(`ingest:${identity.sub}`, 6)) {
    return Response.json({ error: "Zu viele Indexläufe. Bitte kurz warten." }, { status: 429 });
  }
  const result = await ingestContent(true);
  return Response.json(result, { headers: { "cache-control": "private, no-store" } });
}
