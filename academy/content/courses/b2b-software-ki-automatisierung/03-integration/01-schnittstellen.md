---
title: Schnittstellen und Berechtigungen
summary: Wie bestehende ERP-Systeme angebunden werden.
example: true
---

# Schnittstellen und Berechtigungen

Modularium kann bestehende ERP-Systeme anbinden, wenn Schnittstellen, Datenformate und Berechtigungen das zulassen. Die Integration wird anhand dieser drei Punkte geplant, nicht anhand eines pauschalen Versprechens.

## Fragen vor der Anbindung

- Welche Objekte müssen gelesen oder geschrieben werden, etwa Artikel, Belege oder Preise?
- Gibt es eine dokumentierte API, einen Dateiexport oder nur eine Datenbank?
- Welche Konten dürfen lesen, und welche dürfen schreiben?
- Wie werden Fehler zurückgemeldet, damit niemand einen stillen Datenverlust übersieht?

## API-first und modular

Die öffentliche Positionierung nennt API-first und modulare Architektur. Für den Kurs heißt das: zuerst den Vertrag der Schnittstelle festlegen, dann den kleinsten lauffähigen Datenaustausch bauen, dann überwachen.
