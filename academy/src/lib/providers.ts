export type ProviderName = "mock" | "openai" | "xai" | "browser";

export type ProviderStatus = {
  llm: ProviderName;
  embeddings: ProviderName;
  speech: ProviderName;
  llmReady: boolean;
  embeddingsReady: boolean;
  speechServerReady: boolean;
  mockMode: boolean;
};

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function requested(name: string): string {
  return env(name).toLowerCase() || "auto";
}

export function resolveProviders(): ProviderStatus {
  const openai = env("OPENAI_API_KEY") !== "";
  const xai = env("XAI_API_KEY") !== "";

  const llmRequest = requested("LLM_PROVIDER");
  let llm: ProviderName = "mock";
  if (llmRequest === "openai" && openai) llm = "openai";
  else if (llmRequest === "xai" && xai) llm = "xai";
  else if (llmRequest === "mock") llm = "mock";
  else if (llmRequest === "auto") llm = xai ? "xai" : openai ? "openai" : "mock";

  const embeddingRequest = requested("EMBEDDING_PROVIDER");
  let embeddings: ProviderName = "mock";
  if (embeddingRequest === "openai" && openai) embeddings = "openai";
  else if (embeddingRequest === "mock") embeddings = "mock";
  else if (embeddingRequest === "auto") embeddings = openai ? "openai" : "mock";

  const speechRequest = requested("SPEECH_PROVIDER");
  let speech: ProviderName = "browser";
  if (speechRequest === "openai" && openai) speech = "openai";
  else if (speechRequest === "browser" || speechRequest === "mock") speech = "browser";
  else if (speechRequest === "auto") speech = openai ? "openai" : "browser";

  return {
    llm,
    embeddings,
    speech,
    llmReady: llm !== "mock",
    embeddingsReady: embeddings !== "mock",
    speechServerReady: speech === "openai",
    mockMode: llm === "mock" || embeddings === "mock",
  };
}

export function openaiKey(): string {
  return env("OPENAI_API_KEY");
}

export function xaiKey(): string {
  return env("XAI_API_KEY");
}

export function openaiChatModel(): string {
  return env("OPENAI_CHAT_MODEL") || "gpt-4o-mini";
}

export function openaiEmbeddingModel(): string {
  return env("OPENAI_EMBEDDING_MODEL") || "text-embedding-3-small";
}

export function xaiChatModel(): string {
  return env("XAI_CHAT_MODEL") || "grok-4-1-fast-non-reasoning";
}
