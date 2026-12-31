import { openaiKey, resolveProviders } from "./providers";

export async function transcribeGerman(audio: Blob, filename: string): Promise<string> {
  if (resolveProviders().speech !== "openai") {
    throw new Error("Server-Spracherkennung ist nicht konfiguriert.");
  }
  const body = new FormData();
  body.set("model", "whisper-1");
  body.set("language", "de");
  body.set("file", audio, filename);
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${openaiKey()}` },
    body,
  });
  if (!response.ok) throw new Error(`Spracherkennung antwortete mit ${response.status}`);
  const json = (await response.json()) as { text?: string };
  return (json.text ?? "").trim();
}

export async function speakGerman(text: string): Promise<ArrayBuffer> {
  if (resolveProviders().speech !== "openai") {
    throw new Error("Server-Sprachausgabe ist nicht konfiguriert.");
  }
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      authorization: `Bearer ${openaiKey()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      input: text.slice(0, 1500),
    }),
  });
  if (!response.ok) throw new Error(`Sprachausgabe antwortete mit ${response.status}`);
  return response.arrayBuffer();
}
