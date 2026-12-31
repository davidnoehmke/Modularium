import { AssistantPanel } from "@/components/AssistantPanel";
import { resolveProviders } from "@/lib/providers";

export const dynamic = "force-dynamic";

export default function AssistantPage() {
  const providers = resolveProviders();
  return (
    <>
      <p className="eyebrow">Gespräch</p>
      <h1>Sprach- und Textassistent</h1>
      <p className="lead">
        Sprich Deutsch oder schreibe. Der Assistent erklärt, fasst zusammen und fragt ab. Jede Antwort nennt
        die Lektion, aus der sie stammt.
      </p>
      <AssistantPanel speechServer={providers.speechServerReady} mockMode={providers.mockMode} />
    </>
  );
}
