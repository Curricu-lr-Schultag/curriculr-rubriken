# Curricu:lr Rubriken

Live-Bewertung für Referate und Vorträge. Vanilla-JavaScript mit Vite, gebaut zu **einer** HTML-Datei.
Zweck, Datenklasse und Abweichungen: `PRODUCT.md`. Familien-Regeln: `.claude/rules/curriculr/`.

## Befehle
`npm run dev` · `npm run lint` · `npm test` · `npm run build`

## Aufbau
- `src/main.js` – Zustand, Ereignisse, Rahmen der Oberfläche
- `src/ui/` – Ansichten und Druck
- `src/logic/` – Fachlogik als reine Funktionen, getestet in `tests/`
- `src/presets/` – Vorlagen und Fach-Add-ons
- `src/design/` – Familien-Dateien, hier nicht ändern

## Zu beachten
- Die Version steht nur in `package.json`.
- Keine Schülerdaten speichern. In `localStorage` liegen ausschließlich anonyme Vorlagen.
- Die fertige Datei muss offline laufen: keine Nachlade-Adressen.
