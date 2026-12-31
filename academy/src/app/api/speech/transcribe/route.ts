import { requireLearner } from "@/lib/auth";
import { allowRequest } from "@/lib/rate-limit";
import { transcribeGerman } from "@/lib/speech";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireLearner(request);
  if (identity instanceof Response) return identity;
  if (!allowRequest(`stt:${identity.sub}`, 12)) {
    return Response.json({ error: "Zu viele Sprachanfragen." }, { status: 429 });
  }
  const form = await request.formData();
  const file = form.get("audio");
  if (!(file instanceof Blob) || file.size === 0 || file.size > 2_000_000) {
    return Response.json({ error: "Ungültige Audiodatei." }, { status: 400 });
  }
  try {
    const text = await transcribeGerman(file, "sprache.webm");
    return Response.json({ text }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("transcribe failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "Spracherkennung fehlgeschlagen." }, { status: 502 });
  }
}
