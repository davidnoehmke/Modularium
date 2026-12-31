export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureIndex } = await import("./lib/rag/ingest");
    await ensureIndex().catch((error: unknown) => {
      console.error("Academy-Index konnte beim Start nicht aufgebaut werden", error);
    });
  }
}
