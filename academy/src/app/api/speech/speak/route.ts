import { requireLearner } from "@/lib/auth";
import { allowRequest } from "@/lib/rate-limit";
import { speakGerman } from "@/lib/speech";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireLearner(request);
  if (identity instanceof Response) return identity;
  if (!allowRequest(`tts:${identity.sub}`, 20)) {
    return Response.json({ error: "Zu viele Sprachausgaben." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length < 1) return Response.json({ error: "Kein Text." }, { status: 400 });
  try {
    const audio = await speakGerman(text);
    return new Response(audio, {
      headers: {
        "content-type": "audio/mpeg",
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("speak failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "Sprachausgabe fehlgeschlagen." }, { status: 502 });
  }
}
