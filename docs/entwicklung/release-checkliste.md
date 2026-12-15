# Release-Checkliste

Stand für 1.0.0 (14.12.2026). Vor jedem Release die Haken zurücksetzen und neu prüfen.
„(selbst)“ prüft ein Mensch am Gerät.

- [x] `npm run lint` ohne Meldungen
- [x] `npm test` grün
- [x] `npm audit --audit-level=high` ohne Funde
- [x] `npm run build` erfolgreich
- [x] Kontrastprüfung der Familienfarben (`check-contrast.mjs` aus curriculr-design)
- [x] PDF in Edge: A4, A5 und Feed-Up-Bogen
- [x] `CHANGELOG.md` enthält den Abschnitt zur Version
- [x] Version in `package.json` passt
- [ ] (selbst) Drucken als PDF in Safari
- [ ] (selbst) Bewerten an einem echten iPad
- [ ] (selbst) Hell- und Dunkelmodus ansehen
- [ ] CI auf `main` grün (erst nach dem Hochladen möglich)

Bekannte Grenze: Die längste Vorlage mit allen Hinweisen ergibt in A4 zwei Seiten.

## Ablauf
1. `[Unreleased]` in `CHANGELOG.md` zu `## [X.Y.Z] – JJJJ-MM-TT` machen.
2. `npm version X.Y.Z --no-git-tag-version` setzt die Version.
3. Commit `chore: release vX.Y.Z`.
4. Nach ausdrücklicher Freigabe: Tag `vX.Y.Z` setzen und hochladen. `release.yml` erstellt das Release.
