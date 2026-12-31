import { openaiEmbeddingModel, openaiKey, resolveProviders } from "../providers";

const DIM = 256;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/ß/g, "ss")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9äöü]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length > 2);
}

function hashToken(token: string): number {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mockEmbed(text: string): number[] {
  const vector = new Array<number>(DIM).fill(0);
  const tokens = tokenize(text);
  for (const token of tokens) {
    const hash = hashToken(token);
    vector[hash % DIM] += 1;
    vector[(hash >>> 8) % DIM] += 0.5;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}

export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / ((Math.sqrt(na) || 1) * (Math.sqrt(nb) || 1));
}

export function lexicalScore(query: string, content: string): number {
  const q = new Set(tokenize(query));
  if (q.size === 0) return 0;
  const c = new Set(tokenize(content));
  let hit = 0;
  for (const token of q) if (c.has(token)) hit += 1;
  return hit / q.size;
}

async function openaiEmbed(texts: string[]): Promise<number[][]> {
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      authorization: `Bearer ${openaiKey()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: openaiEmbeddingModel(), input: texts }),
  });
  if (!response.ok) {
    throw new Error(`Embedding-Anbieter antwortete mit ${response.status}`);
  }
  const json = (await response.json()) as { data: { embedding: number[]; index: number }[] };
  return json.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const providers = resolveProviders();
  if (providers.embeddings === "openai") {
    const batches: number[][] = [];
    for (let i = 0; i < texts.length; i += 32) {
      batches.push(...(await openaiEmbed(texts.slice(i, i + 32))));
    }
    return batches;
  }
  return texts.map(mockEmbed);
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  return vector;
}
