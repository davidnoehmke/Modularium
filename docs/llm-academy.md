# Modularium LLM Academy

Startkurs: 8 Module, 250 Minuten, Wissenscheck und Praxisaufgaben im Browser. Der Lehrplan wird aus dem öffentlichen, ausschließlich lesbaren Supabase-Lektionskatalog geladen; bei Netzfehlern greift ein lokaler Snapshot. Fortschritt wird lokal gespeichert. Die Datenbank enthält bereits eine RLS-geschützte Fortschrittstabelle, aber noch keine aktive Anmeldung oder Synchronisierung in der Kursoberfläche.

## Architektur und nächste Schritte
- GitHub: Quellcode, SQL-Migration, Tests und Review.
- Vercel: statischer Kurs unter /llm-academy/; vorhandene Security-Header bleiben erhalten. Preview vor Merge; kein DNS-Wechsel.
- Supabase: veröffentlichte generische Lektionen; private Tabellen für mandantenbezogene Wissensquellen, Chunks, Evaluationsfälle und -läufe. Keine Kunden-, Produktiv- oder Trainingsdaten eingefüllt.
- Lokale Inferenz: Ollama auf eigenem Linux-Rechner, Modell aus dem lokalen Katalog auswählen; keine öffentliche Portfreigabe. Vercel ist kein dauerhafter Modellserver.
- Nächste Ausbaustufe: kontrollierter Ingestion-Worker (Quellenfreigabe, Hash, Chunking, Embeddings und getrennte Mandantenrechte), Retrieval und zitierte Antworten, Gateway mit Auth, Rate-Limits, Kostenobergrenze und Evaluations-Gate. Kein automatisches Training der Modellgewichte; Änderungen an Wissensbestand und Prompts versionieren. Keine Secrets in Browser oder Git.

## Betrieb
- Datenbankmigration: supabase/migrations/20261231060806_modularium_llm_academy.sql (bereits auf Modularium Enterprise angewendet).
- Kursveröffentlichung: node scripts/build-static.mjs
- Test: node --test tests/llm-academy.test.mjs
- Offizielle Lektüre: https://ollama.com/ ; https://supabase.com/docs/guides/database/postgres/row-level-security ; https://vercel.com/docs
- Produktionsfreigabe erst nach Preview-QA; für echte Inferenz separate Runtime und Budgetfreigabe.
