# Recall

Persönliche Lern-App fürs Handy: Karteikarten mit FSRS-Wiederholung, ausgerichtet auf den Klausurtag, mit ruhiger Oberfläche. Sie liegt auf
[skavos.github.io/engram](https://skavos.github.io/engram/). Repo und Adresse heißen weiter `engram`, damit Installation und Daten erhalten bleiben.

## Was die App kann

- **Heute:** alles, was heute dran ist, für alle Fächer zusammen höchstens 200 Karten wie in Anki, in den Einstellungen auf 20 bis 300 anpassbar. Wie lange du für eine Karte brauchst, ändert daran nichts. Ist weniger dran, bist du früher fertig. Jedes Fach geht in einem Zug durch. Aufhören kannst du jederzeit, der Rest wartet. Was du nicht weißt, kommt in der Runde wieder, bis du es einmal gewusst hast. Nach dem Tagesziel sind weitere Runden freiwillig.
- **Lernmenge bis zur Klausur:** In den Einstellungen siehst du je Fach, wie viel du dann etwa weißt, und unter dem Regler, ob die Karten am Tag reichen oder wie viele empfohlen sind. Das ist eine Modellrechnung für deine Karten, keine Vorhersage der Note.
- **Klausur:** Mit Datum lernt man zuerst, was am Klausurtag am meisten bringt. Die Startseite zeigt, wie viel du dann etwa weißt.
- **Auswertung** (Einstellungen): wie das Lernen läuft, was du von Recall benutzt und was schiefging. „Bericht kopieren“ macht daraus einen Text zum Weitergeben, ohne Karten und ohne Key. Gezählt wird nur auf dem Handy.
- **Karten erstellen:** aus Skript oder Folien mit einem fertigen Prompt für ein Sprachmodell, oder selbst als Frage, Lückentext oder verdecktes Bild. Jeder Vorschlag wird einzeln geprüft.
- **Karten verbessern** und **fehlende Karten finden**, ebenfalls mit Prüfen.
- **Mathe und Informatik:** Formeln, „Methode erkennen“ und Lösungswege, die nach und nach mehr verdecken.
- **Anki:** Umzug mit Lernstand, Verlauf und Bildern.
- **Sicherung:** als Datei, oder von selbst in die eigene Nextcloud, wenn Klarheit im selben Browser verbunden ist. Nur in eine Richtung.

Alles läuft offline, die Daten liegen auf dem Handy.

## Aus Anki übernehmen

1. Anki am Computer: *Datei, Exportieren*, Format **Anki-Stapelpaket (.apkg)**, „Alle Stapel“, Häkchen bei **Einschließlich Zeitplanung** und **Einschließlich Medien** (gern auch *Stapelprofile*, darin stecken die FSRS-Parameter).
2. Datei aufs Handy bringen und in der App unter „Erstellen“ im ⋯-Menü „Aus Anki übernehmen“ wählen. Dafür kurz online sein.

Übernommen werden Fächer (oberster Stapel), Themen, Lernstand, der ganze Verlauf, ausgesetzte Karten, Bilder, Tabellen, Formeln, Lückentexte und Bildverdeckungen. Das Schlagwort `Klausurfrage` wird zu „Sehr wichtig“. Ein zweiter Import ergänzt neue Karten und geänderte Texte, der Lernstand in der App bleibt. Der Textexport (.txt) geht auch, enthält aber weder Lernstand noch Bilder. Töne werden nicht übernommen.

## Entwickeln

```bash
npm install
npm run dev      # http://localhost:5173/engram/
npm test         # Logik, Datenbank, Farbkontraste, Simulationen
npm run build    # Typprüfung und fertige App in dist/
```

Ein Push auf `main` veröffentlicht über `.github/workflows/deploy.yml` auf GitHub Pages (Settings, Pages, Source: GitHub Actions).

```text
src/
├── core/       reine Lernlogik ohne Oberfläche, mit Tests
├── db/         Dexie-Schema, Sicherung, Vorlage und Prüfung des Imports
├── anki/       Umzug aus Anki
├── ai/         eigener Gemini-Key (freiwillig)
├── optimizer/  Nachjustieren der FSRS-Parameter
└── ui/         Seiten (screens), Bausteine (components), Farben (tokens.css)
```

## Dokumentation

| Datei | Inhalt |
|---|---|
| [AGENTS.md](AGENTS.md) | Regeln und Wünsche, verbindlich für jede Änderung. `CLAUDE.md` bindet sie nur ein. |
| [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md) | was entschieden und verworfen wurde, mit Gründen und Messungen |
| [docs/UX-LEITFADEN.md](docs/UX-LEITFADEN.md) | Studien zu Lernen, Motivation und Bedienung |
| [docs/UX-PRUEFUNG.md](docs/UX-PRUEFUNG.md) | was geprüft ist und was noch offen ist |
