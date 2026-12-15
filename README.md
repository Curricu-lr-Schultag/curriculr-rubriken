# Curricu:lr Rubriken

Referate und Vorträge live bewerten und direkt danach eine Rückmeldung ausgeben – ohne Server und ohne Anmeldung.

![CI](https://github.com/curricu-lr-schultag/curriculr-rubriken/actions/workflows/ci.yml/badge.svg)
![Lizenz](https://img.shields.io/badge/Lizenz-MPL--2.0-blue)

![Live-Bewertung mit Stoppuhr, Vorlagenwahl und Kriterien](docs/anleitung/bilder/live-bewertung.png)

## Funktionen
- Sechs Vorlagen für Sek I und Sek II, dazu Fach-Add-ons
- Stoppuhr mit Zielzeit, auch mit zwei Phasen (Vortrag und Fachgespräch)
- Einzel- und Gruppenvorträge mit zwei bis vier Personen
- Gewichtung je Kriterium (1×, 2×, 3×)
- Rückmeldung kopieren oder als A4, A5-Doppeldruck und Feed-Up-Bogen drucken
- Eigene Vorlagen speichern und als Datei sichern oder weitergeben

## Für wen?
Lehrkräfte, die am iPad oder Laptop während eines Vortrags bewerten.

## Installation
Keine Installation nötig. Als Website öffnet die App über das Curricu:lr Federmäppchen.
Alternativ die Datei `curriculr-rubriken.html` aus dem neuesten
[Release](../../releases/latest) herunterladen und im Browser öffnen.

## Datenschutz
**Datenklasse 0:** keine personenbezogenen Daten. Es gibt kein Namensfeld.
Einzelheiten stehen in [DATENSCHUTZ.md](DATENSCHUTZ.md).

## Hilfe
[Kurzanleitung](docs/anleitung/kurzanleitung.md) oder der Knopf **Hilfe** in der App.
Sicherheitslücken bitte wie in [SECURITY.md](SECURITY.md) beschrieben melden.

## Entwicklung
Voraussetzung: Node.js ab Version 22.13.

```bash
npm ci          # Zusatzprogramme installieren
npm run dev     # Entwicklungsserver starten
npm run lint    # Code prüfen
npm test        # Tests ausführen
npm run build   # fertige Datei nach dist/index.html bauen
```

## Lizenz
Quellcode: [Mozilla Public License 2.0](LICENSE). Anleitungen und Bilder: CC BY 4.0.
Die Wortmarke Curricu:lr und das Logo sind von der Lizenz ausgenommen.
Fremde Bestandteile stehen in [THIRD_PARTY.md](THIRD_PARTY.md).

---
Teil der Curricu:lr-Familie
