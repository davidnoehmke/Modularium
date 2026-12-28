# Betrieb des Modularium-Kundenportals

Die drei Migrationen liegen in supabase/migrations. Auf dem Projekt in Frankfurt sind sie bereits angewendet. Nur public.modularium_portal und public.modularium_entitled sind als RPC für angemeldete Konten vorgesehen. Das Schema licensing bleibt aus der Liste freigegebener Data-API-Schemas ausgeschlossen.

## Kunden aufnehmen

1. Im Supabase-Auth-Dashboard die geschäftliche Identität und den Auftrag prüfen. Ein bestätigtes Konto über den betrieblichen Onboarding-Prozess bereitstellen. Temporäres Passwort getrennt und sicher übermitteln. Der Nutzer ändert es unter „Mein Konto“. Ein Konto ohne Mitgliedschaft sieht keine Firmendaten.
2. Als Betreiber im SQL-Editor die geprüfte Konto-ID verwenden. Platzhalter vor Ausführung ersetzen. Die Funktion genau einmal pro neuer Firma aufrufen und die zurückgegebene UUID übernehmen.

```sql
select licensing.onboard('<Firma>', '<Konto-UUID>');
```

3. Nur vereinbarte Konditionen in EUR-Cent hinterlegen. Je Domain und Modul eine Zeile anlegen. Bei Bündeln den Gesamtpreis nur einmal berechnen und enthaltene Positionen mit null Cent anlegen. Die Referenz muss pro Zeile eindeutig sein. Das Enddatum ist exklusiv in UTC.

```sql
insert into licensing.contracts(tenant,reference,terms,module,domain,starts,ends,cadence,cents)
values ('<Firma-UUID>','<Referenz>','<Vereinbarte Konditionen>','room','shop.example',
        current_date,current_date+30,'once',29900) returning id;
```

4. Nach Vertragsfreigabe im SQL-Editor ausführen. Weitere zulässige Zustände sind paused und revoked. Ein Widerruf ist endgültig. Nach Aktivierung schaltet ein Inhaber oder Administrator das Modul im Portal frei.

```sql
select licensing.contract_state('<Vertrags-UUID>','active');
```

Weitere Module sind light, substrate und calendar. Die Rollen finance und viewer haben keine Schreibrechte. Nur Inhaber verwalten Teamrechte und sehen das Protokoll. Administratoren sehen Verträge, ändern Markenauftritt und Freischaltungen. Finanznutzer sehen Verträge und Abrechnungen.

## Einbindung und Betrieb

Ein Modulserver ruft POST /rest/v1/rpc/modularium_entitled mit dem Publishable Key als apikey und dem Supabase-Benutzertoken als Bearer auf. JSON enthält org, product und host. Die Domain muss aus der vertrauenswürdigen Serverkonfiguration stammen. Nur bei HTTP 200 und dem JSON-Wert true Zugriff gewähren. Für anonyme Shopbesucher ist vor Einbettung ein separater serverseitiger Adapter erforderlich. Ein Frontend-Schalter allein schützt kein externes Modul.

Die monatliche Abrechnung mit cadence monthly erfolgt im Voraus am Starttag und danach am entsprechenden Kalendertag, höchstens am Monatsende. Der stündliche Auftrag modularium-billing erstellt tagesaktuelle Sollpositionen. Die UI-Deaktivierung stoppt die Abrechnung nicht. Pausen überspringen Fälligkeiten. Nach einem ganztägigen Ausfall cron.job_run_details prüfen und fehlende Positionen manuell gegen Vertrags- und Pausenhistorie abgleichen. Details stehen in licensing.events. Tatsächliche Rechnungen, Steuern, Zahlungseingänge und Mahnungen extern bearbeiten. Erst nach Zahlungsabgleich paid_at setzen.

```sql
update licensing.charges set paid_at=now()
where tenant='<Firma-UUID>' and id=<Positionsnummer> and paid_at is null;
```

Regression mit tests/isolation.sql als Betreiber in einer Testumgebung ausführen. Die Transaktion wird zurückgerollt. Für einen Frontend-Rollback die vorherige Vercel-Version einsetzen. Datenbank und Auditverlauf erhalten.
