# AGENTS.md – Lernen (Arbeitstitel)

Native Android-App (Kotlin, Compose) für **einen** Nutzer. Sie zeigt Karten schöner und ruhiger als AnkiDroid, **lernt aber über AnkiDroid**. Oberfläche deutsch, Code und Kommentare englisch. Recall im Hauptordner ist eine andere App und bleibt unberührt. Die Regeln zu Zusammenarbeit, Aussehen und Texten in `../AGENTS.md` gelten auch hier, der Abschnitt zu Firefox und die Abschnitte 0 bis 10 nicht.

## Leitidee
**Verlässlich wie Anki, angenehm wie eine App von Apple.** Man öffnet sie, tippt einmal und lernt. Zwischen dieser App, AnkiDroid und Anki am Rechner kann man jederzeit wechseln.

## Verbote (Konflikt melden, nicht still umsetzen)
1. **Keine eigene Lernplanung.** Was drankommt, wann, in welcher Reihenfolge und mit welchen Grenzen, entscheidet AnkiDroid. Eigenes rät höchstens und sagt das.
2. **Nie direkt in Ankis Datenbank**, nur über die öffentliche Schnittstelle (`anki/AnkiDroid.kt`).
3. **Keine Antwort ohne Nachlesen.** AnkiDroid meldet Erfolg, auch wenn es eine Antwort verwirft. Antworten gehen nur durch `AnswerDesk`.
4. **Keine Internet-Erlaubnis.** Karten dürfen Skripte enthalten, nichts davon darf das Handy verlassen.
5. **Schreibende Tests nur mit erfundener Sammlung** (`tools/testsammlung.py`), nie mit der echten. `RealAnkiTest` und `tools/geraet.sh` prüfen das selbst.
6. Kein eigener Abgleich mit AnkiWeb, kein umgebautes AnkiDroid (Gründe in `docs/ENTSCHEIDUNGEN.md`).

## Aufbau
- `anki/`: Vertrag (`Anki`) und Anbindung (`AnkiDroid`)
- `study/`: Ablauf ohne Android (`StudySession`, `AnswerDesk`), Tests Pflicht
- `card/`: Kartenseite (`assets/card/`), Bilder und Töne (`MediaFolder`)
- `ui/`: bisher nur ein schlichtes Gerüst. Das Aussehen wird erst nach der Wahl des Entwurfs gebaut.
- `entwurf/index.html`: drei bedienbare Entwürfe

**Zurücknehmen:** Die Schnittstelle kann das nicht. Darum wartet die letzte Antwort im `Journal` auf dem Speicher, bis die nächste Antwort aufgedeckt oder die App verlassen wird. Die Karte, die solange zu sehen ist, ist die zweite aus Ankis Reihe.

## Prüfen
- Vor jedem Commit: `./gradlew testDebugUnitTest lintDebug assembleDebug` (Android SDK nötig, in der Cloud lässt es sich installieren).
- `.github/workflows/lernen.yml` prüft jeden Push am emulierten Handy gegen das echte AnkiDroid: gleiche Antworten wie Ankis Bibliothek (`tools/vergleich.py`), Fehlerfälle, Bilder, Abbruch, Dunkel, große Schrift. Die Bilder stehen als base64 zwischen `===SHOT` und `===END` im Protokoll.
- Neue Fassung von AnkiDroid: dort die Nummer hochsetzen und `anki==` in `testsammlung.py`, `vergleich.py` und im Ablauf anpassen.

## Wo steht was
- `docs/HANDYTEST.md`: gefahrloser erster Test am echten Handy
- `docs/ENTSCHEIDUNGEN.md`: Vergleich der Wege, was AnkiDroid kann und was nicht, Entwürfe, offene Fragen. **Vor einer Änderung lesen.**
