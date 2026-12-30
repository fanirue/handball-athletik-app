# Handball-Athletik

Trainingsplaner für Handball-Athletik als installierbare Web-App. Sie plant Krafttraining und Prävention um Spiele, Handballtraining und Beschwerden herum, führt durch das Training und läuft vollständig offline.

**Datenschutz:** Es gibt keinen Server, kein Konto und kein Tracking. Alle Angaben liegen nur in der IndexedDB des eigenen Geräts. In diesem Repository sind keine persönlichen Daten. Bitte auch keine Backups oder Kalenderdateien einchecken.

## Auf dem iPhone installieren
Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“. Danach nur noch über das Symbol starten.

## Entwicklung
```
npm ci
npm run dev       # Entwicklungsserver
npm test          # Trainingslogik, Backup, Kalenderdateien
npm run build     # Produktionsversion in dist/
npm run e2e       # Abläufe im Browser, braucht Chrome (Pfad über CHROME)
node tests/e2e/webkit.mjs   # Kurztest in WebKitGTK unter Linux
```
Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht.

## Aufbau
- `src/engine`: Trainingslogik als reine Funktionen (Kalender, Wochenplanung, Progression, Beschwerden, Übungen, Animationen, Quellen)
- `src/store`: Speicher, Backup, Kalenderdateien
- `src/ui`: Oberfläche

## Fachliche Grundlage
Die Quellen stehen mit DOI oder Link in `src/engine/sources.ts` und in der App unter Profil. Jede Regel ist als Studie, DHB-Empfehlung, eigene Annahme oder Vorgabe gekennzeichnet. Die App ersetzt keine ärztliche oder physiotherapeutische Beratung.
