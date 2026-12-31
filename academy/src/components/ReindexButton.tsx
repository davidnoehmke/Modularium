"use client";

import { useState } from "react";

export function ReindexButton() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <button
        className="btn"
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setStatus("Index wird neu aufgebaut …");
          const response = await fetch("/api/ingest", { method: "POST" });
          const json = (await response.json()) as { chunks?: number; error?: string };
          setBusy(false);
          setStatus(response.ok ? `Fertig: ${json.chunks} Abschnitte.` : json.error || "Indexlauf fehlgeschlagen.");
        }}
      >
        Index neu aufbauen
      </button>
      {status ? <p className="status">{status}</p> : null}
    </div>
  );
}
