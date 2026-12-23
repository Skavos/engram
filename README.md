# Recall

(Repo und URL heißen aus Kompatibilitätsgründen weiter `engram`.)

Persönliche Lern-App (Android-PWA) mit FSRS-Wiederholung, Klausur-Priorität und ruhiger Oberfläche.
Verbindliche Projektregeln: [`CLAUDE.md`](CLAUDE.md). Warum etwas so ist: [`docs/ENTSCHEIDUNGEN.md`](docs/ENTSCHEIDUNGEN.md).

```bash
npm install
npm run dev      # http://localhost:5173/engram/
npm test         # Vitest (src/core/__tests__)
npm run build    # Typecheck + Produktions-Build nach dist/
```

## Aus Anki übernehmen

1. Anki am Computer: *Datei → Exportieren …*, Format **Anki-Stapelpaket (.apkg)**, „Alle Stapel“,
   Häkchen bei **Einschließlich Zeitplanung** und **Einschließlich Medien** (gern auch *Stapelprofile* –
   darin stecken die FSRS-Parameter).
2. Datei aufs Handy bringen (z. B. Google Drive) und in der App unter
   *Erstellen → ⋯ → Aus Anki übernehmen* die Datei auswählen. Dafür kurz online sein.

Übernommen werden Fächer (oberster Stapel), Themen, Lernstand (Stabilität, Schwierigkeit, Fälligkeit),
der ganze Verlauf, ausgesetzte Karten, Bilder, Tabellen, Formeln, Lückentexte und Bildverdeckungen.
Das Schlagwort `Klausurfrage` wird zu „sehr wichtig“. Ein zweiter Import ergänzt neue Karten und
geänderte Texte; der Lernstand in der App bleibt. Der Textexport (.txt) geht auch, enthält aber
weder Lernstand noch Bilder. Töne werden nicht übernommen.

## Deploy

Push auf `main` → GitHub Actions (`.github/workflows/deploy.yml`) → GitHub Pages
unter https://skavos.github.io/engram/. In den Repo-Einstellungen muss unter
*Pages → Build and deployment → Source* „GitHub Actions“ gewählt sein.
