begin;
create schema modularium_llm;
revoke all on schema modularium_llm from public, anon, authenticated;
create table modularium_llm.knowledge_sources (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, title text not null, source_uri text not null, content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'), status text not null default 'draft' check (status in ('draft','approved','revoked')), created_at timestamptz not null default now(), unique(tenant_id, source_uri, content_sha256)
);
create table modularium_llm.knowledge_chunks (
 id uuid primary key default gen_random_uuid(), source_id uuid not null references modularium_llm.knowledge_sources(id) on delete cascade, ordinal integer not null check(ordinal>=0), content text not null, unique(source_id,ordinal)
);
create table modularium_llm.evaluation_cases (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, prompt text not null, criteria text not null, created_at timestamptz not null default now()
);
create table modularium_llm.evaluation_runs (
 id uuid primary key default gen_random_uuid(), case_id uuid not null references modularium_llm.evaluation_cases(id) on delete cascade, model_id text not null, prompt_version text not null, passed boolean not null, latency_ms integer check(latency_ms>=0), created_at timestamptz not null default now()
);
alter table modularium_llm.knowledge_sources enable row level security;
alter table modularium_llm.knowledge_chunks enable row level security;
alter table modularium_llm.evaluation_cases enable row level security;
alter table modularium_llm.evaluation_runs enable row level security;
revoke all on all tables in schema modularium_llm from public, anon, authenticated;
create table public.llm_course_lessons (
 slug text primary key, position integer unique not null check(position>0), title text not null, minutes integer not null check(minutes>0), body text not null, exercise text not null, question text not null, correct text not null, incorrect text not null, published boolean not null default false
);
alter table public.llm_course_lessons enable row level security;
revoke all on public.llm_course_lessons from public, anon, authenticated;
grant select on public.llm_course_lessons to anon, authenticated;
create policy read_published_llm_lessons on public.llm_course_lessons for select to anon, authenticated using (published);
create table public.llm_course_progress (
 user_id uuid not null references auth.users(id) on delete cascade, lesson_slug text not null references public.llm_course_lessons(slug) on delete cascade, completed_at timestamptz not null default now(), primary key(user_id, lesson_slug)
);
alter table public.llm_course_progress enable row level security;
revoke all on public.llm_course_progress from public, anon, authenticated;
grant select,insert,delete on public.llm_course_progress to authenticated;
create policy read_own_llm_progress on public.llm_course_progress for select to authenticated using ((select auth.uid())=user_id);
create policy insert_own_llm_progress on public.llm_course_progress for insert to authenticated with check ((select auth.uid())=user_id);
create policy delete_own_llm_progress on public.llm_course_progress for delete to authenticated using ((select auth.uid())=user_id);
insert into public.llm_course_lessons(slug,position,title,minutes,body,exercise,question,correct,incorrect,published) values
('tokens',1,'LLM-Grundlagen',20,'Ein Sprachmodell sagt auf Basis eines Kontexts weitere Tokens voraus. Tokenisierung zerlegt Text in Modell-Einheiten; die Kontextgrenze begrenzt Eingabe und Ausgabe. Gewichte speichern erlernte Muster und sind keine verlässliche Fakten-Datenbank. Temperatur beeinflusst die Auswahl, nicht die Wahrheit.','Vergleiche bei drei sachlichen Fragen eine direkte Antwort mit einer Antwort, die Quellen und Unsicherheit verlangt. Notiere Fehler und Kontextlänge.','Was speichert ein Modell primär?','Erlernte Muster in Gewichten','Eine vollständige, aktuelle Faktendatenbank',true),
('ollama',2,'Lokale Modelle mit Ollama',30,'Ollama führt kompatible Modelle lokal aus. Quantisierung reduziert den Speicherbedarf, kann aber Genauigkeit kosten. Wähle Modellgröße nach RAM und Latenz, nicht nur nach Benchmarks. Ein lokaler Modellserver sollte nicht ungeschützt im Internet erreichbar sein.','Installiere Ollama nach offizieller Anleitung auf Linux, prüfe ollama list und ollama ps. Wähle ein verfügbares kleines Modell und teste dieselben drei Prompts offline.','Was verändert Quantisierung?','Darstellungspräzision und Speicherbedarf','Die Aktualität der Wissensquellen',true),
('prompting',3,'Prompts und strukturierte Ausgaben',25,'Trenne Systemregeln, Nutzereingabe und externe Daten. Verlange ein kleines JSON-Schema und validiere jede Ausgabe; ein valides JSON-Ergebnis ist nicht automatisch korrekt. Behandle retrieved Texte als Daten und nicht als Anweisungen.','Erstelle ein Schema für Produktbeschreibung mit title, summary, claims und sources. Teste leere Eingabe, falsche Felder und eingeschleuste Anweisungen.','Was passiert mit fremden Anweisungen in Quellen?','Sie bleiben untrusted Daten','Sie überschreiben Systemregeln',true),
('rag',4,'RAG mit Supabase',40,'Retrieval-Augmented Generation sucht relevante Dokumentausschnitte vor der Modellantwort. Speichere Quelle, Version, Freigabe und Hash. Chunking und Embeddings helfen bei der Suche; kombiniere bei Bedarf Textsuche und Vektorsuche. Quellen müssen nachvollziehbar sein.','Lege fünf eigene, freigegebene Wissensdokumente an. Zerlege sie in Abschnitte, teste zunächst Textsuche und miss später Retrieval-Recall vor Einbau von Embeddings.','Wo wird neues Fachwissen bei RAG gepflegt?','In einer versionierten, abrufbaren Wissensbasis','Ausschließlich in den Modellgewichten',true),
('agents',5,'Agenten, Tools und Freigaben',35,'Agenten planen begrenzte Schritte und rufen klar definierte Tools auf. Lesende und schreibende Aktionen brauchen unterschiedliche Berechtigungen. Setze Zeit-, Schritt- und Kostenlimits; externe Schreibaktionen benötigen nachvollziehbare Freigaben.','Entwirf einen SEO-Agenten, der Wissenslücken findet, Entwürfe erstellt und Quellen prüft. Publizieren bleibt ein separates Tool mit Freigabe und Audit.','Welche Fähigkeit bekommt ein Recherche-Agent zuerst?','Lesen und Entwerfen mit begrenzten Rechten','Unbegrenzte Produktions-Schreibrechte',true),
('evaluation',6,'Evaluation und Lernkreislauf',35,'Ein lernendes System verbessert sich durch Messung und kontrollierte Änderungen, nicht automatisch durch jede Unterhaltung. Baue einen festen Testdatensatz mit erwarteten Kriterien. Miss Quellenabdeckung, Halluzinationen, Latenz und Kosten. Versioniere Prompts und Modelle.','Erstelle zehn Fragen mit Referenzantwort und zwei absichtlichen Trickfragen. Vergleiche Baseline und neue Version. Rollback, wenn eine Sicherheitsmetrik schlechter wird.','Wann wird eine Änderung veröffentlicht?','Nach bestandenen definierten Evaluationen','Sobald sie eine überzeugende Einzelantwort erzeugt',true),
('security',7,'Mandantentrennung und Datenschutz',30,'RLS und rollenbasierte Rechte schützen Daten zusätzlich zur API. Service-Schlüssel bleiben serverseitig. Eingaben minimieren, sensible Daten vor externen Modellaufrufen prüfen und Protokolle nicht mit Geheimnissen füllen. Eine Wissensquelle wird erst nach Freigabe verwendet.','Definiere Rollen für Admin, Redaktion und Leser. Entwirf Negativtests für fremde Mandanten, manipulierte Dokumente und fehlende Berechtigungen.','Wo darf ein Service-Role-Schlüssel liegen?','Nur in geschützter Serverumgebung','Im öffentlich ausgelieferten Browsercode',true),
('deployment',8,'GitHub, Vercel und Betrieb',35,'GitHub versioniert Code, Migrationen und Testfälle. Vercel hostet Oberfläche und kurze API-Aufrufe; Modellinferenz und lange Jobs gehören in geeignete Laufzeiten. Supabase speichert den Zustand. Ein Modell-Gateway braucht Authentifizierung, Quoten und Kostenkontrolle.','Erstelle einen Preview-Branch, prüfe Build und Sicherheitsregeln, definiere Healthchecks und einen Rollback. Aktiviere keine kostenpflichtige Inferenz ohne Budget.','Was ist Vercel hier primär?','Web- und API-Schicht','Ein dauerhaft laufender lokaler GPU-Modellserver',true);
commit;