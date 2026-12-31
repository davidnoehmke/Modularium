---
title: Quellen und Zielfelder
summary: ERP, CSV und Lieferantenkataloge auf ein Zielmodell abbilden.
example: true
downloads:
  - title: Vorlage Feldzuordnung
    file: /downloads/vorlage-feldzuordnung.md
---

# Quellen und Zielfelder

Der Data Harmonizer soll Produktdaten aus ERP, CSV und Lieferantenkatalogen vereinheitlichen, validieren und für weitere Systeme aufbereiten. Der erste Schritt ist eine Feldzuordnung: welches Quellfeld welchem Zielfeld entspricht.

## Häufige Quellen

- ERP-Export mit Artikelnummer, Bezeichnung und Preis
- CSV aus dem Einkauf mit abweichenden Spaltennamen
- Lieferantenkatalog mit anderen Einheiten oder fehlenden Pflichtattributen

## Zielmodell

Das Zielmodell legt Pflichtattribute fest, zum Beispiel Artikelnummer, Bezeichnung, Einheit und Gewicht. Ohne Zielmodell bleibt jede Vereinheitlichung eine Sammlung von Einzelfällen.
