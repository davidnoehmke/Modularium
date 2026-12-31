import { requireLearner } from "@/lib/auth";
import { answerQuestion, type ChatTurn } from "@/lib/assistant";
import { allowRequest } from "@/lib/rate-limit";
import { SLUG } from "@/lib/paths";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireLearner(request);
  if (identity instanceof Response) return identity;
  if (!allowRequest(`chat:${identity.sub}`, 20)) {
    return Response.json({ error: "Zu viele Anfragen. Bitte kurz warten." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as
    | { message?: unknown; history?: unknown; courseSlug?: unknown; lessonSlug?: unknown }
    | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (message.length < 2) {
    return Response.json({ error: "Bitte eine Frage eingeben." }, { status: 400 });
  }
  const courseSlug = typeof body?.courseSlug === "string" && SLUG.test(body.courseSlug) ? body.courseSlug : undefined;
  const lessonSlug = typeof body?.lessonSlug === "string" && SLUG.test(body.lessonSlug) ? body.lessonSlug : undefined;
  const history = Array.isArray(body?.history)
    ? body.history.flatMap((turn) => {
        if (!turn || typeof turn !== "object") return [];
        const role = (turn as ChatTurn).role;
        const content = (turn as ChatTurn).content;
        if ((role !== "user" && role !== "assistant") || typeof content !== "string") return [];
        return [{ role, content: content.slice(0, 2000) }];
      })
    : [];
  try {
    const result = await answerQuestion({ message, history, courseSlug, lessonSlug });
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("chat failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "Die Antwort konnte nicht erzeugt werden." }, { status: 502 });
  }
}
