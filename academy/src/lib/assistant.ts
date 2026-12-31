import { lessonHref } from "./content";
import { openaiChatModel, openaiKey, resolveProviders, xaiChatModel, xaiKey } from "./providers";
import { retrieve, type RetrievedChunk } from "./rag/retrieve";

export type Citation = {
  courseSlug: string;
  courseTitle: string;
  moduleTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  heading: string;
  href: string;
  excerpt: string;
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type AssistantAnswer = {
  answer: string;
  citations: Citation[];
  mode: string;
  grounded: boolean;
};

type Intent = "quiz" | "summary" | "explain" | "ask";

function detectIntent(message: string): Intent {
  const text = message.toLowerCase();
  if (/(quiz|abfrag|prüf mich|pruef mich|teste mich|fragen stellen)/.test(text)) return "quiz";
  if (/(zusammenfass|fass zusammen|überblick|ueberblick|kurzfassung)/.test(text)) return "summary";
  if (/(erklär|erklaer|nochmal|noch einmal|erneut|anders erklären)/.test(text)) return "explain";
  return "ask";
}

function citationsFrom(chunks: RetrievedChunk[]): Citation[] {
  const seen = new Set<string>();
  const citations: Citation[] = [];
  for (const chunk of chunks) {
    const key = `${chunk.courseSlug}:${chunk.lessonSlug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      courseSlug: chunk.courseSlug,
      courseTitle: chunk.courseTitle,
      moduleTitle: chunk.moduleTitle,
      lessonSlug: chunk.lessonSlug,
      lessonTitle: chunk.lessonTitle,
      heading: chunk.heading,
      href: lessonHref(chunk),
      excerpt: chunk.content.replace(/\s+/g, " ").slice(0, 220),
    });
  }
  return citations;
}

function contextBlock(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] Kurs: ${chunk.courseTitle}\nModul: ${chunk.moduleTitle}\nLektion: ${chunk.lessonTitle}\nAbschnitt: ${chunk.heading}\n${chunk.content}`,
    )
    .join("\n\n");
}

function sentences(text: string): string[] {
  return text
    .replace(/\n+/g, ". ")
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.length > 40);
}

function mockAnswer(intent: Intent, message: string, chunks: RetrievedChunk[]): string {
  if (chunks.length === 0 || chunks[0].score < 0.08) {
    return "Dazu finde ich in den vorliegenden Kursinhalten keine belastbare Stelle. Bitte formuliere die Frage mit Begriffen aus einer Lektion oder öffne zuerst den passenden Kurs.";
  }
  const citations = citationsFrom(chunks);
  const cite = citations.map((item) => `„${item.lessonTitle}“ (${item.courseTitle})`).join("; ");
  const pool = chunks.flatMap((chunk) => sentences(chunk.content)).slice(0, 8);

  if (intent === "quiz") {
    const questions = citations.slice(0, 3).map((item, index) => {
      return `${index + 1}. Was ist der Kern von „${item.heading || item.lessonTitle}“ in der Lektion „${item.lessonTitle}“?`;
    });
    return `Gerne, hier ist eine kurze Abfrage nur aus dem Kursmaterial:\n\n${questions.join("\n")}\n\nWenn du antwortest, gleiche ich deine Antwort mit den Lektionen ab. Quellen: ${cite}.`;
  }
  if (intent === "summary") {
    return `Kurzfassung aus dem Kursmaterial:\n\n${pool.slice(0, 4).join(" ")}\n\nQuellen: ${cite}.`;
  }
  if (intent === "explain") {
    return `Nochmal in einfachen Worten, nur anhand der Lektionen:\n\n${pool.slice(0, 5).join(" ")}\n\nQuellen: ${cite}.`;
  }
  return `Laut Kursmaterial:\n\n${pool.slice(0, 5).join(" ")}\n\nQuellen: ${cite}.`;
}

async function llmComplete(system: string, history: ChatTurn[], user: string): Promise<string> {
  const providers = resolveProviders();
  const messages = [
    { role: "system", content: system },
    ...history.slice(-6),
    { role: "user", content: user },
  ];
  if (providers.llm === "xai") {
    const response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${xaiKey()}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: xaiChatModel(), temperature: 0.2, messages }),
    });
    if (!response.ok) throw new Error(`Sprachmodell antwortete mit ${response.status}`);
    const json = (await response.json()) as { choices: { message: { content: string } }[] };
    return json.choices[0]?.message?.content?.trim() || "";
  }
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${openaiKey()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: openaiChatModel(), temperature: 0.2, messages }),
  });
  if (!response.ok) throw new Error(`Sprachmodell antwortete mit ${response.status}`);
  const json = (await response.json()) as { choices: { message: { content: string } }[] };
  return json.choices[0]?.message?.content?.trim() || "";
}

export async function answerQuestion(input: {
  message: string;
  history?: ChatTurn[];
  courseSlug?: string;
  lessonSlug?: string;
}): Promise<AssistantAnswer> {
  const message = input.message.trim().slice(0, 2000);
  const intent = detectIntent(message);
  const query =
    intent === "ask"
      ? message
      : `${message} ${input.lessonSlug ?? ""} ${input.courseSlug ?? ""}`.trim();
  const retrieved = await retrieve(query, {
    courseSlug: input.courseSlug,
    lessonSlug: input.lessonSlug,
    limit: intent === "summary" || intent === "quiz" ? 6 : 5,
  });
  const grounded = retrieved.length > 0 && retrieved[0].score >= 0.08;
  const chunks = grounded
    ? retrieved.filter((chunk) => chunk.score >= retrieved[0].score * 0.72)
    : [];
  const citations = grounded ? citationsFrom(chunks) : [];
  const providers = resolveProviders();

  if (providers.llm === "mock") {
    return {
      answer: mockAnswer(intent, message, grounded ? chunks : []),
      citations,
      mode: "mock",
      grounded,
    };
  }

  const system = `Du bist der Lernassistent der Modularium Academy. Antworte ausschließlich auf Deutsch.
Nutze nur den bereitgestellten Kurskontext. Erfinde keine Fakten, Preise, Zertifizierungen oder Leistungsversprechen.
Wenn der Kontext die Frage nicht trägt, sage das klar.
Nenne am Ende die verwendeten Lektionen als Quellen im Format: Quellen: „Lektionstitel“ (Kurstitel).
Absichten: erklären, zusammenfassen, abfragen. Bei Quizfragen zuerst Fragen stellen, keine erfundenen Fakten.
Beispielinhalte bleiben als solche erkennbar, wenn der Kontext das sagt.`;

  const user = `Absicht: ${intent}
Frage: ${message}

Kurskontext:
${grounded ? contextBlock(chunks) : "(kein passender Kurskontext)"}`;

  const answer = await llmComplete(system, input.history ?? [], user);
  return { answer, citations, mode: providers.llm, grounded };
}
