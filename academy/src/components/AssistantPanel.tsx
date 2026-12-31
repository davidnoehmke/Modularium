"use client";

import { useMemo, useRef, useState } from "react";

type Citation = {
  href: string;
  lessonTitle: string;
  courseTitle: string;
  excerpt: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

type Props = {
  courseSlug?: string;
  lessonSlug?: string;
  speechServer: boolean;
  mockMode: boolean;
};

export function AssistantPanel({ courseSlug, lessonSlug, speechServer, mockMode }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState("Textchat ist bereit. Spracheingabe nutzt Deutsch.");
  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const history = useMemo(
    () => messages.map(({ role, content }) => ({ role, content })),
    [messages],
  );

  async function ask(question: string) {
    const message = question.trim();
    if (!message || busy) return;
    setBusy(true);
    setMessages((current) => [...current, { role: "user", content: message }]);
    setText("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, history, courseSlug, lessonSlug }),
      });
      const json = (await response.json()) as {
        answer?: string;
        citations?: Citation[];
        error?: string;
        mode?: string;
      };
      if (!response.ok) throw new Error(json.error || "Antwort fehlgeschlagen");
      const answer = json.answer || "";
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer, citations: json.citations },
      ]);
      setStatus(json.mode === "mock" ? "Antwort aus dem lokalen Beispielindex." : "Antwort aus dem Kursindex.");
      await speak(answer);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unbekannter Fehler");
    } finally {
      setBusy(false);
    }
  }

  async function speak(answer: string) {
    if (!answer) return;
    if (speechServer) {
      const response = await fetch("/api/speech/speak", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: answer }),
      });
      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        await audio.play().catch(() => undefined);
        return;
      }
    }
    if (typeof speechSynthesis === "undefined") return;
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = "de-DE";
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }

  function browserListen() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      setStatus("Dieser Browser unterstützt keine Spracherkennung. Bitte den Textchat nutzen.");
      return;
    }
    const recognition = new Speech();
    recognition.lang = "de-DE";
    recognition.interimResults = false;
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const said = event.results[0]?.[0]?.transcript ?? "";
      setListening(false);
      if (said) void ask(said);
    };
    recognition.onerror = () => {
      setListening(false);
      setStatus("Spracheingabe fehlgeschlagen. Bitte den Textchat nutzen.");
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    setStatus("Ich höre zu …");
    recognition.start();
  }

  async function serverListen() {
    if (listening && media.current) {
      media.current.stop();
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    chunks.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      setListening(false);
      const blob = new Blob(chunks.current, { type: recorder.mimeType || "audio/webm" });
      const form = new FormData();
      form.set("audio", blob, "sprache.webm");
      const response = await fetch("/api/speech/transcribe", { method: "POST", body: form });
      const json = (await response.json()) as { text?: string; error?: string };
      if (!response.ok || !json.text) {
        setStatus(json.error || "Spracherkennung fehlgeschlagen.");
        return;
      }
      await ask(json.text);
    };
    media.current = recorder;
    setListening(true);
    setStatus("Aufnahme läuft. Nochmal tippen zum Senden.");
    recorder.start();
  }

  return (
    <section className="panel" aria-labelledby="assistent-titel">
      <p className="eyebrow">Lernassistent</p>
      <h2 id="assistent-titel">Fragen, erklären, abfragen</h2>
      <p>
        Der Assistent antwortet nur aus den Kursinhalten und nennt die Lektion.
        {mockMode ? " Ohne API-Schlüssel läuft er im Beispielmodus." : ""}
      </p>
      <div className="messages" aria-live="polite">
        {messages.map((message, index) => (
          <article key={index} className={`bubble ${message.role}`}>
            <strong>{message.role === "user" ? "Du" : "Assistent"}</strong>
            <p>{message.content}</p>
            {message.citations && message.citations.length > 0 ? (
              <div className="citations">
                {message.citations.map((citation) => (
                  <p className="cite" key={citation.href}>
                    Quelle: <a href={citation.href}>{citation.lessonTitle}</a> · {citation.courseTitle}
                    <br />
                    {citation.excerpt}
                  </p>
                ))}
              </div>
            ) : null}
          </article>
        ))}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(text);
        }}
      >
        <label htmlFor="frage">Frage oder Auftrag</label>
        <textarea
          id="frage"
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Zum Beispiel: Was bedeutet White Label? Oder: Quiz mich zur Room-Studio-Pilotlizenz."
        />
        <div className="row">
          <button className="btn" type="submit" disabled={busy}>
            Senden
          </button>
          <button
            className="btn secondary"
            type="button"
            onClick={() => (speechServer ? void serverListen() : browserListen())}
            disabled={busy}
          >
            {listening ? "Aufnahme beenden" : "Sprechen"}
          </button>
          <button className="btn secondary" type="button" onClick={() => void ask("Fasse die aktuelle Lektion zusammen.")}>
            Zusammenfassen
          </button>
          <button className="btn secondary" type="button" onClick={() => void ask("Erklär das noch einmal.")}>
            Nochmal erklären
          </button>
          <button className="btn secondary" type="button" onClick={() => void ask("Quiz mich zu diesem Stoff.")}>
            Quiz
          </button>
        </div>
      </form>
      <p className="status">{status}</p>
    </section>
  );
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognition;
    webkitSpeechRecognition?: new () => SpeechRecognition;
  }
}
