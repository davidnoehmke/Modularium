# Modularium Academy

Erste Fassung der Academy für [academy.modularium.io](https://academy.modularium.io). Die bestehende Website [modularium.io](https://www.modularium.io/) bleibt die statische Vercel-Auslieferung dieses Repositories. Die Academy ist eine eigene Next.js-App in diesem Ordner.

## Lokal starten

```bash
cd academy
npm install
npm run dev
```

Die App liegt dann unter `http://127.0.0.1:4310`. Ohne API-Schlüssel laufen Sprachmodell und Embeddings im Beispielmodus. Der Textchat und die Browser-Sprache bleiben nutzbar.

## Inhalte pflegen

Kurse liegen unter `content/courses/<kurs>/`:

- `course.md` mit Titel, Kurztext und `example: true` für Beispielinhalt
- Modulordner wie `01-pilotprojekte/` mit `module.md`
- Lektionen wie `01-ausgangslage.md`

Optionale Frontmatter-Felder: `video` (nur `https://www.youtube-nocookie.com/...` oder `https://player.vimeo.com/...`) und `downloads` mit Dateien unter `/downloads/`.

Nach Änderungen in der laufenden App unter **Inhalte** den Index neu aufbauen. Beim Start prüft die App den Inhalts-Hash und indexiert bei Änderung neu.

## Anbieter

| Rolle | auto ohne Schlüssel | mit Schlüssel |
| --- | --- | --- |
| Sprachmodell | Beispielantworten aus den Treffern | `XAI_API_KEY` (Grok) oder `OPENAI_API_KEY` |
| Embeddings | Hash-Vektoren plus Stichwortsuche | `OPENAI_API_KEY` |
| Sprache | Browser, Deutsch | `OPENAI_API_KEY` für Whisper und TTS |

`LLM_PROVIDER`, `EMBEDDING_PROVIDER` und `SPEECH_PROVIDER` können `auto`, `mock`/`browser`, `openai` oder `xai` setzen.

## Anmeldung

Auf Grok Build kommt die Anmeldung vom Host. Die App liest die Identität nur serverseitig. Lokal erscheint die simulierte Vorschau-Person, nicht ein echtes Konto.
