# CLAUDE.md – Recall (vormals Engram; persönliche Lern-App, Android-PWA)

- **App-Name:** Recall (Manifest `name` und `short_name`: „Recall“; bis Dez. 2026 „Engram“ – Repo, URL, IndexedDB-Name `engram` und Backup-Format `engram-backup` bleiben unverändert, damit Installation und Daten erhalten bleiben)
- **Repo:** https://github.com/Skavos/engram
- **Live-URL:** https://skavos.github.io/engram/ → in `vite.config.ts` `base: '/engram/'`, ebenso `scope` und `start_url` im PWA-Manifest

> Diese Datei ist verbindlich. `docs/RECHERCHE.md` (die ausführliche Recherche) und `docs/UX-LEITFADEN.md`
> (UX-, Verhaltens- und Lernpsychologie mit Prüfplan) sind nur Hintergrund.
> Wenn eine Anforderung gegen Abschnitt 6 („Verbote“) verstößt: **stoppen und den Konflikt melden**, nicht still umsetzen.
> Abweichungen vom Rest dieser Datei sind erlaubt, wenn sie lernpsychologisch besser sind – siehe Abschnitt 10.

## Vor jeder Änderung: lohnt sie sich?
Gilt für jede Änderung an der App, auch wenn der Nutzer sie selbst vorschlägt, und für eigene Vorschläge. „Never change a running system“: Was läuft, bleibt, wenn der Nutzen nicht klar größer ist. Vor dem Bauen prüfen:
1. **Zweck:** Hilft sie dem, wofür die App da ist, oder schadet sie ihm?
2. **Risiko:** Was könnte dabei kaputtgehen (Daten, Bedienung, Offline, Updates)?
3. **Aufwand:** Lohnt sie sich, obwohl die App dadurch komplexer wird? Geht es einfacher oder ganz ohne?

Spricht etwas dagegen: erst kurz und ehrlich sagen und eine Empfehlung geben, dann den Nutzer entscheiden lassen. Spricht nichts dagegen: einfach machen, ohne Rückfrage.

## 0. Kontext
- **Ein einziger Nutzer** (ich), ein Android-Handy, privat. Keine Accounts, kein Backend, kein Multi-User.
- Fächer: Theorie (z. B. Psychologie) **und** Mathe/Informatik (KI-Studium). Karten brauchen deshalb Markdown + LaTeX.
- Ziel: Ich öffne die App gern, bin in < 1,5 s auf Karte 1, und jede Minute zahlt auf die nächste Klausur ein.

## 1. Stack (nicht ändern ohne Rückfrage)
- **Vite + React + TypeScript (strict) + Tailwind**
- **vite-plugin-pwa** (Manifest, Service Worker, offline-fähig, installierbar über Chrome „Zum Startbildschirm“)
- **Dexie** (IndexedDB) für alle Daten
- **ts-fsrs** (offizielle FSRS-6-Implementierung) – **FSRS NICHT selbst implementieren**
- **KaTeX** + **markdown-it** zum Rendern von Karten
- **Vitest** für Tests
- Deploy: **GitHub Actions → GitHub Pages** (Workflow `deploy.yml`, `base` in `vite.config.ts` korrekt auf den Repo-Namen setzen)

Struktur:
```
src/core/      # reine TS-Logik, null React-Imports (Scheduler, Prioritäten, Session-Ablauf, Re-Entry)
src/core/__tests__/
src/db/        # Dexie-Schema + Migrationen
src/ui/        # Screens + Komponenten
src/ui/tokens.css
```

## 2. Datenmodell (Kern)
- `Deck { id, name, kind: 'theorie' | 'mint', examDate?: ISO-Datum }`
- `Card { id, deckId, front, back, explanation?, source?: { doc, page? }, topic?, weight: 1|2|3, fsrs: ts-fsrs Card, suspended, createdAt }`
- `ReviewLog` – ts-fsrs ReviewLog + `cardId`, `deckId`, `sessionId`, `durationMs?`
- `Settings { dailyMinutes (10–60), geminiApiKey?, lastActiveAt, lastBackupAt? }`
- Importierte Karten liegen bis zur Prüfung in einer eigenen Tabelle `drafts` (nicht in `cards`).
- Zeit immer real (`Date`), nie „gespielte“ Tage.
- **Lerntag beginnt um 4:00** (nicht Mitternacht): Tagesziel, „heute schon gewusst“, Wochenrhythmus und Re-Entry zählen in Lerntagen. Klausurdaten bleiben Kalenderdaten.

## 3. Kernlogik (`src/core`)
1. **Scheduler:** ts-fsrs mit Default-Parametern, `request_retention = 0.9`. Kein Parameter-Fitting im MVP.
2. **Bewertung (2+2):** große Buttons „Noch nicht“ (Again) / „Gewusst“ (Good); dezente Chips „Mühsam“ (Hard) / „Sofort da“ (Easy).
3. **Klausur-Priorität (wenn Deck ein `examDate` hat):** pro Karte
   `gain = weight * (E[R am Klausurtag | heute wiederholt] − R am Klausurtag ohne Wiederholung)`.
   Die Folgezustände liefert `scheduler.repeat()`, R liefert ts-fsrs (Vergessenskurve, siehe unten). Sortiere fällige + neue Karten nach `gain`.
   Neue Karten mit Gewicht 3 müssen spätestens 5 Tage vor der Klausur eingeführt sein.
   In den letzten 3 Tagen: Karten mit R(Klausurtag) ≥ 0,94 überspringen.
   Ohne Klausurdatum: normale FSRS-Fälligkeit.
   R wird mit ts-fsrs' `forgetting_curve` und der **echten verstrichenen Zeit** (Bruchteile von Tagen) berechnet; `get_retrievability` rundet auf ganze Tage ab und taugt nicht für „Klausur morgen früh“. Auf ganzen Tagen identisch.
   Am Klausurtag selbst bleibt die Klausur bis Tagesende aktiv (Morgen-Runde vor dem Test).
   **Endspurt (≤ 2 Kalendertage vor der Klausur):** alle aktiven Karten sind Kandidaten – auch nicht fällige und heute schon gewusste –, solange R(Klausurtag) < 0,94; Sortierung nach `gain`; mind. 5 Min. Abstand je Karte. Gilt für Sprint und Extra-Runde.
4. **Tagesziel statt Tagesgrenze:** Das Ziel ergibt sich aus `dailyMinutes` (Startschätzung ≈ 8 Karten/Minute, später aus echten Zeiten). Die Warteschlange zeigt immer nur das aktuelle Ziel, nie den ganzen Rückstand. Ist das Ziel erreicht, ist der Tag **voll geschafft**. Mehr lernen ist aber jederzeit möglich (siehe 3.7).
   **Sprint-Blöcke:** Ein Sprint dauert ≈ 5 Min. (≈ 40 Karten bei 8/Min.); das Tagesziel wird blockweise serviert, dazwischen „Block geschafft“ mit „Weiter“ / „Später weiter“.
   Neue Karten ohne Klausurdatum: höchstens 20 % des Tagesziels (mind. 5) pro Tag.
5. **Re-Entry nach ≥ 3 Tagen Pause:** keine Backlog-Zahl zeigen. Kurzer Hinweis „Willkommen zurück – wir starten leicht.“ Reihenfolge: 5 Karten mit höchstem aktuellem R, danach absteigend nach `weight * (R(heute) − R(morgen))`.
6. **Session-Ablauf:** 1–2 sichere Warmup-Karten → Kernblock → letzte Karte ist, wenn es in der Session einen Fehler gab, eine dieser Karten erneut (Session endet nicht auf einem Fehler). Neue Konzepte: erst 3 Karten desselben Themas am Stück, danach gemischt innerhalb des Decks (nie fachfremd mischen).
7. **Extra-Runden (Mehr lernen, wann immer ich will):** Anders als bei Anki darf ich beliebig viele Sessions pro Tag starten, auch nach erreichtem Tagesziel, ohne in Menüs wie „Benutzerdefiniertes Lernen“ zu müssen. Eine Extra-Runde hat 10 Karten, die so ausgewählt werden:
   1. Fällige Karten, die nicht ins Tagesziel gepasst haben
   2. Neue Karten (bei Klausurdatum nach `gain`, sonst nach Gewicht)
   3. Karten, die bald fällig werden, sortiert nach dem niedrigsten aktuellen R
   - Karten, die heute schon mit „Gewusst“ oder „Sofort da“ bewertet wurden, kommen nicht nochmal dran (Ausnahme: Endspurt, siehe 3.3).
   - Karten mit sehr hohem R (> 0,95) überspringen, weil eine Wiederholung dann kaum etwas bringt. Diese Begründung **nicht** als Verbot formulieren.
   - Frühe Wiederholungen ganz normal mit ts-fsrs und der real verstrichenen Zeit bewerten. Das Modell kommt damit korrekt zurecht.
   - Ist wirklich nichts Sinnvolles mehr übrig, ruhig anzeigen: „Für heute ist alles Wichtige erledigt – neue Karten erstellen?“

## 4. Karten erstellen (Active Curation)
**Phase 1 – ohne API:**
- Screen „Aus Skript oder Folien“ (unter „Erstellen“) zeigt einen **fertigen Prompt mit Kopier-Button** (siehe unten). Ich kopiere ihn in Claude/Gemini-Chat, hänge mein Skript/Folien an und füge das JSON-Ergebnis zurück in die App ein.
- Import-JSON wird mit Zod validiert. Fehler verständlich anzeigen.
- **Kein Direktimport.** Importierte Karten landen in „Prüfen“ und werden in 10er-Batches durchgegangen: Karte + Quelle sehen → 1 Tap Gewicht (1× / 2× / 3× / Verwerfen) → optional ein eigener Satz („in eigenen Worten“ oder „eigenes Beispiel“), der als `explanation` gespeichert wird. Erst dann aktiv.

Prompt-Vorlage (in der App als Konstante hinterlegen):
```
Erstelle aus dem angehängten Material Lernkarten als JSON-Array.
Format: [{"front": "...", "back": "...", "source": {"doc": "Dateiname", "page": 12}, "topic": "..."}]
Regeln: eine Idee pro Karte; Frage verlangt aktives Abrufen (kein Ja/Nein, kein Multiple Choice);
Antwort max. 2 Sätze; Formeln in LaTeX ($...$); immer Seitenzahl angeben;
bei Mathe: statt konkreter Zahlenaufgaben lieber „Welches Verfahren passt, wenn …?“ und Definitionen/Sätze.
Gib NUR das JSON aus.
```

**Phase 3 – optional Gemini:** In den Einstellungen kann ich einen eigenen Gemini-API-Key eintragen (nur lokal in IndexedDB, nie im Code, nie im Repo, nie in URLs). Dann geht derselbe Prompt direkt aus der App raus; Ergebnis landet trotzdem in „Prüfen“. Ohne Key bleibt der Copy-Paste-Weg.

## 5. UX-Regeln (alle Screens)
- **Kein 3D-Flip.** Frage bleibt stehen, Antwort klappt darunter auf. Kernbegriff dezent hervorgehoben. Erklärung + Quelle erst per Tap.
- „Antwort zeigen“ wird erst nach ~1,5 s voll aktiv (sichtbar, aber gedimmt davor).
- ~~Etwa jede 5. Karte (zufällig): kleines Textfeld „2–5 Stichworte“ vor dem Aufdecken.~~ Entfernt, siehe 10.
- **Daumenzone:** alle häufigen Aktionen unten, Touch-Targets ≥ 48 px. Seltene Aktionen (Bearbeiten, Aussetzen) oben rechts im Menü.
- **Dashboard: genau eine Hauptaktion** („Runde starten“ + Fach + geschätzte Minuten). Ist das Tagesziel erreicht, steht dort ein ruhiges „Heute geschafft.“, und die Hauptaktion wird zu „Extra-Runde (10 Karten)“. Darunter ruhig: nächste Klausur, Wochenrhythmus.
- Im Sprint: keine Bottom-Navigation, kein Timer, nur eine sehr dünne, blasse Fortschrittslinie oben.
- **Abschluss-Screen:** echte Werte (z. B. „Am Klausurtag abrufbar 74 %, vorher 71 %“), Wochenrhythmus („4 von 5 Tagen“), eine Zeile Vorschau auf morgen. Buttons: „Fertig für heute“ (primär) / „Noch 10 Karten“ (dezent, startet sofort eine Extra-Runde nach 3.7).
- **Wochenrhythmus 5 von 7** statt Tages-Streak. Verpasste Tage werden nicht rot markiert.
- Optik: „Karteikasten“ (siehe 10), Light + Dark (System folgen), 8-pt-Raster, Lesebreite ≤ 65ch, Übergänge 150–250 ms ease-out, `prefers-reduced-motion` respektieren.
- Sprache der UI: Deutsch, freundlich, nie schuldzuweisend.
- **Eine Funktion = eine Optik:** Hauptaktion = gefüllter Button (einer pro Screen); gleichwertige Alternativen = umrandeter Button; Ausweg = Text-Button; Wert wählen = Chip; Ansicht umschalten = Segment-Schalter; etwas Neues anlegen = gestrichelter „+“-Button; Aufklappen = Pfeil ›. Schriftrollen siehe 10.
- **Wenig Text:** Hinweise max. eine Zeile; Anleitungen nur beim ersten Mal; Seltenes (Quelle, Thema, Prompt-Text) zugeklappt.

## 6. Verbote
1. Rote „X überfällig“-Zahlen oder Schuld-Texte
2. Tages-Streaks, Streak-Freezes
3. XP, Münzen, Badges, Leaderboards
4. KI-Karten ohne Prüf-Schritt direkt in den aktiven Pool
5. Sichtbarer Regler für `desired_retention` (höchstens unter „Erweitert“, max. 0,92)
6. Konfetti, Maskottchen, dekorative Animationen im Sprint
7. 3D-Card-Flip
8. FSRS-Parameter auf der ersten Ebene der Einstellungen
9. API-Keys im Code, in `.env` im Repo oder in GitHub Secrets für den Client-Build
10. Neue Abhängigkeiten ohne kurzen Grund im PR-Text

## 7. Datensicherheit (wichtig, weil kein Sync)
- Beim ersten Start `navigator.storage.persist()` anfragen; Status in den Einstellungen anzeigen.
- **Export/Import** des kompletten Datenbestands als JSON-Datei (Einstellungen → „Sicherung“). Hinweis auf dem Dashboard, wenn die letzte Sicherung mindestens 7 Tage alt ist (auf Wunsch, vorher 14) (dezent, nicht rot).
- Dexie-Schema versionieren; Migrationen nie destruktiv.

## 8. Reihenfolge
**Phase 1 – nutzbares MVP**
1. Projekt-Setup, PWA, Deploy-Workflow, Tokens
2. `src/core` + Tests (siehe unten), Dexie-Schema
3. Screens: Dashboard, Sprint (inkl. Aufklappen + 2+2), Abschluss, Extra-Runden (3.7), Deck-Liste, Karte manuell anlegen/bearbeiten, JSON-Import + Prüf-Flow, Einstellungen mit Backup
4. Seed-Deck „Kognitionspsychologie“ mit ~15 Beispielkarten (nur im Dev-Modus)

**Phase 2** – Klausurdatum + Priorität (3.3), Re-Entry (3.5), Wochenrhythmus, Tagesminuten-Regler mit Live-Prognose der Klausur-Abrufwahrscheinlichkeit.

**Phase 3** – Gemini-Key optional, Kartentyp „Methode erkennen“ für MINT (Aufgabe → welches Verfahren?), einfache Lückenschritt-Beispiele (Lösungsweg, letzter Schritt verdeckt).

**Später / nicht jetzt:** Sync, Parameter-Fitting, Sprachantworten, Lerngruppen, native App.

### Pflicht-Tests (`src/core/__tests__`)
- Retrievability bei t = S ist 0,90 (±1e-6) – über ts-fsrs geprüft.
- Klausur-Priorität: In einer Simulation (z. B. 300 Karten, 14 Tage, festes Tageslimit) liegt der gewichtete mittlere R am Klausurtag **höher** als bei reiner Fälligkeits-Sortierung, und alle Gewicht-3-Karten sind ≥ 5 Tage vorher eingeführt. (Relativer Vergleich, keine festen Prozentwerte.)
- Re-Entry: nach simulierten 10 Tagen Pause stehen 5 Karten mit höchstem R vorne, danach absteigend sortiert nach gewichtetem 24-h-Verlust.
- Session mit Fehlern endet auf einer zuvor falsch beantworteten Karte.
- Extra-Runde nach erreichtem Tagesziel liefert Karten in der Reihenfolge aus 3.7 und enthält keine Karte, die heute schon mit Good/Easy bewertet wurde.
- Simulationen deterministisch (fester Seed).

## 9. Vor jedem Commit
Kurz prüfen und im Commit/PR-Text abhaken: Abschnitt 5 eingehalten? Etwas aus Abschnitt 6 eingebaut? Tests grün? `npm run build` ok?

## 10. Abweichungen & Freiheiten
- **Lernpsychologie vor Buchstabe:** Claude darf von dieser Datei abweichen, wenn es lernpsychologisch oder ergonomisch besser ist. Kurz im Commit begründen und hier eintragen. Die Verbote aus Abschnitt 6 bleiben Verbote; Konflikte mit ihnen weiterhin melden.
- Mit dem Nutzer abgestimmt bzw. seither umgesetzt:
  - Endspurt vor Klausuren (3.3, Ausnahme zu 3.7)
  - Sprint-Blöcke à ≈ 5 Min. (3.4)
  - Lerntag beginnt um 4:00 (2)
  - R mit echter Zeit über `forgetting_curve` statt `get_retrievability` (3.3)
  - Datenmodell-Ergänzungen: `topic`, `durationMs`, `lastBackupAt`, Tabelle `drafts` (2)
  - Bildschirm bleibt im Sprint an (Wake Lock); neue Karte blendet in 200 ms ein (5)
  - Kartentypen (Phase 3): `Card.cardType?: 'basic' | 'method' | 'steps'` und `steps?: string[]` (2). Lösungsweg-Karten verdecken nicht nur den letzten Schritt, sondern nach und nach mehr (Backward Fading: verdeckt = min(n−1, 1 + ⌊Erfolge/2⌋)) – lernpsychologisch besser als ein fixer letzter Schritt.
  - MINT-Fächer bekommen einen Zusatz zur Prompt-Vorlage (Methode erkennen + Lösungsweg); die Vorlage aus 4 selbst bleibt unverändert.
  - Gemini (Phase 3): `Settings.geminiModel?`; das Modell wird aus der Modell-Liste des eigenen Keys gewählt (neuestes Flash zuerst), Key nur im Header `x-goog-api-key`, nicht im Backup-Export.
  - Prüfen (4): Karte lässt sich vor dem Übernehmen korrigieren (⋯ → Karte bearbeiten); die Chat-Antwort wird per Tipp aus der Zwischenablage eingefügt, Textfeld nur als Ausweg.
  - Eigene FSRS-Parameter (3.1): unter Einstellungen → Erweitert lassen sich in Anki optimierte Parameter (17/19/21 Werte, auf FSRS-6 migriert) übernehmen; ohne sie gelten die Defaults. Grund: auf über 1000 eigenen Wiederholungen angepasst ist genauer als der Durchschnitt. Kein Fitting in der App.
  - Optik (5): „Karteikasten“ (auf Wunsch eigenständiger, ersetzt „Papier & Tinte“; Vorbild ist der Gegenstand, nicht ein Stil):
    - Jedes Fach ist eine Registerkarte mit Reiter in eigener Kartenfarbe (`Deck.tone?`, sechs Farben in `core/tones.ts`, automatisch vergeben, unter ⋯ → „Name und Farbe“ änderbar). Farbe sagt nur, **welches** Fach, nie wie gut; der Name steht immer dabei.
    - Die einzige Zeichnung sind echte Vergessenskurven (`core/curves.ts`, ts-fsrs): eine Linie pro Karte (höchstens 12, gleichmäßig ausgewählt) vom letzten Lernen (100 %) bis zur Klausur bzw. in 30 Tagen. Alle fächern sich aus einer gemeinsamen Ecke auf, links steht „Zuletzt gelernt“, rechts „Klausur in N Tagen“ (auf Wunsch). Ausprobiert und verworfen: Beginn bei heute (Ursprung fehlt, wirkt abgeschnitten), jede Linie an ihrem eigenen Tag (Gewirr), Punkte an den Enden (unschön). Der Abschluss zeigt vorher (gepunktet) und nachher. Keine Verzierung ohne Bedeutung. Der Maßstab reicht von 100 bis 30 %, nur bei schwächeren Karten tiefer, damit gleiche Höhe in fast jedem Fach dasselbe heißt; erklärt wird „je höher, desto sicherer“, denn eine schwache Karte kann auch flach verlaufen.
    - Startseite: Fächer als gestaffelte Reiter (höchstens zwei hinter dem vordersten, Rest über „Alle Fächer zeigen“); Antippen holt ein Fach nach vorn. Startknopf immer im Bild.
    - Der Sprint bleibt leer: nur Fortschrittslinie und Kernbegriff (nachts auch „Antwort zeigen“) tragen die Fachfarbe.
    - Dunkel: dunkle Karten, nur Reiter, Kante, Kurven und Hauptknopf leuchten – keine großen hellen Flächen am Abend.
    - Darstellung Automatisch/Hell/Dunkel wählbar (Standard: dem System folgen). Kontraste aller Kartenfarben per Test geprüft.
  - Tastatur (5): Solange ein Textfeld aktiv ist, verschwindet die Navigation und die Aktionsleiste rutscht ans Inhaltsende – nichts verdeckt, was man tippt.
  - Automatisches Nachjustieren (3.1, statt „Später: Parameter-Fitting“, auf Wunsch): ab 1000 eigenen Bewertungen, höchstens alle 30 Tage und nach ≥ 200 neuen, passt der offizielle FSRS-Optimierer (`@open-spaced-repetition/binding-wasm32-wasip1`, Single-Thread-WASI, läuft ohne Cross-Origin-Isolation) die Parameter still im Hintergrund an – im Worker, frühestens nach 20 s auf einer ruhigen Seite, nie im Sprint; der Optimierer wird nur dann geladen und nicht vorab gecacht. Neue Werte ersetzen die bisherigen (Anki oder Standard) nur, wenn sie das eigene Vergessen besser vorhersagen (niedrigerer Log-Loss). Status unter Einstellungen → Erweitert.
  - Bewertung (3.2): Standard sind nur „Noch nicht“ / „Gewusst“; „Mühsam gewusst“ / „Sofort gewusst“ lassen sich unter Einstellungen → Erweitert einschalten. Grund: FSRS kommt mit Bestanden/Nicht bestanden fast gleich gut aus, „Mühsam“ wird oft statt „Noch nicht“ gedrückt, und es ist eine Entscheidung weniger pro Karte.
    - Die beiden Knöpfe wiegen gleich viel (auf Wunsch): gleiche Größe und Helligkeit, „Noch nicht“ rötlich, „Gewusst“ grünlich (`GradeButton`, gleiches Gewicht per Test). Vorher war nur „Gewusst“ gefüllt und zog den Daumen an; wer zu oft „Gewusst“ tippt, verfälscht die Abstände. Rot gibt es nur an diesem Knopf, nie an Karten, Zahlen oder Texten.
  - In-Session-Relearning (3.6): Eine Karte mit „Noch nicht“ kommt nach 5 anderen Karten wieder, bis sie einmal gewusst ist (höchstens 4× pro Session), auch wenn die 5 Minuten schon um sind (auf Wunsch, `wrapUp`): Dann kommen nur noch diese Karten. Vorher kam bei Zeitablauf nur eine zurück; bei einem Viertel neuer Karten blieb in 6 von 10 Runden mindestens eine offen. Kostet im Schnitt eine Karte mehr je Runde. Das Ende auf einer zuvor falschen Karte bleibt.
    - Einmal gewusst genügt, zweimal bringt nichts (auf Wunsch geprüft): Dreimal statt einmal pro Tag hilft nach einer Woche, der Vorsprung ist nach drei weiteren Lerntagen weg (Rawson et al. 2018); einmal an drei Tagen schlägt dreimal an einem (68 zu 26 %). Anki verlangt bei neuen Karten zweimal (Lernschritte 1 und 10 Min.), bei vergessenen einmal.
  - Echte Minuten (3.4): Das Tagesziel ist Lernzeit, nicht geschätzte Kartenzahl. Gezählt wird nur sichtbare Zeit, pro Karte höchstens 90 s. Ein Block dauert 5 Min. (oder den Rest) und endet nach der Karte, mit der die Zeit um ist, offene „Noch nicht“-Karten noch eingerechnet (3.6). Das Tempo ist der Mittelwert, nicht der Median.
  - Prüfen in Blöcken (4): 10 Karten je Block, kein Zurück-Pfeil (Ausweg über ⋯ oder die Zurück-Geste). Danach eigene Runden „N geprüfte Karten lernen“ (auf Wunsch, `core/checking.ts`, `src/ui/checked.ts`):
    - Die Runde enthält genau die heute übernommenen Karten, auch umformulierte, ein Fach und höchstens 20 auf einmal, die zuerst geprüften zuerst. Sie sammeln sich über mehrere Blöcke bis zum Ende des Lerntags; „Nächste 10 prüfen“ ist der Hauptknopf, weil Abstand zwischen Lesen und Abrufen mehr bringt.
    - Wer stattdessen einfach das Fach lernt, bekommt sie automatisch mit (auf Wunsch, `checkedFirst`): im Sprint höchstens zur Hälfte, damit Fälliges nicht wartet, in der Extra-Runde höchstens 8 von 10, damit auch sie mit 1–2 sicheren Karten beginnt (leichte Aufgaben am Anfang oder Ende machen eine schwere Runde attraktiver, Finn & Miele 2016); auch umformulierte, die noch nicht fällig sind. Die Startseite sagt dann „Deine frisch geprüften Karten sind dabei.“ Ausnahmen: Re-Entry und Endspurt behalten ihre Reihenfolge.
    - Karten mit offenem Vorschlag von heute und umformulierte, die heute nach dem Prüfen schon gewusst wurden, pausieren an diesem Lerntag in Sprint, Extra-Runde und „Alle durchgehen“. Am nächsten Tag gilt bei ungeprüften wieder die alte Fassung, damit nichts liegen bleibt. Im Endspurt pausiert nichts.
    - „Gewusst“ zählt bei umformulierten Karten beim ersten Mal nach dem Prüfen nicht für den Abstand (die Antwort wurde gerade gelesen), „Noch nicht“ schon. Im Verlauf steht es als `Rating.Manual`: Lernzeit und Lerntag zählen, Trefferquote und Nachjustieren nicht. In der Oberfläche steht dazu nichts (auf Wunsch): Der Hinweis auf dem Abschluss verwirrte nur.
  - Prüfen im Karteikasten (5, auf Wunsch): Warten Karten aufs Prüfen, steht auf der Startseite ein neutraler Reiter „Prüfen“ (`data-tone="paper"`, keine Fachfarbe) direkt hinter dem Fach von heute, statt eines Hinweises. Ist das Tagesziel erreicht, steht er vorn, weil dann nichts mehr hilft als Prüfen; im Endspurt bleibt das Lernen vorn. Ist nichts zu prüfen, gibt es den Reiter nicht; Geprüftes hat keinen eigenen, es gehört zum Fach. Beim Umschalten bleiben dieselben Fächer sichtbar. Im Fach: „N Karten prüfen“ nur für dieses Fach (`#/review/<Fach>`).
    - Beim Prüfen lässt sich jede Entscheidung des Blocks zurücknehmen (Pfeil oben, nach dem Block als Zeile; `undoDecision`). Ein schneller Doppeltipp übernimmt eine Karte nur einmal.
  - Nichts doppelt (4, auf Wunsch, `core/duplicates.ts`): Beim Einfügen fällt weg, was es im Fach schon gibt (gleicher Text bis auf Leerzeichen und Großschreibung). Was noch aufs Prüfen wartet, wird ersetzt, dabei zählt das zuletzt gewählte Fach. „Karten verbessern“ nimmt jede Karte nur einmal und keine, deren Vorschlag noch aufs Prüfen wartet. Bereits doppelte Karten nennt die Fachseite in einer Zeile mit „Entfernen“; die am weitesten gelernte bleibt.
  - Themen (3.6/4/5, auf Wunsch, `core/topics.ts`): Ein Fach mit mehr als 8 Karten und mindestens zwei Themen zeigt statt der langen Liste Zeilen je Thema: Kartenzahl, „etwa N % abrufbar“ (neue zählen 0), aufgeklappt „Alle N durchgehen“ nur für dieses Thema (`#/sprint/<Fach>/all/<Thema>`, eigener Rundenstand) und die Karten. Reihenfolge wie in der Vorlesung, nicht nach Schwäche. Sprint und Extra-Runde mischen weiter, weil Mischen mehr bringt.
    - In der Zeile steht der Name immer über den Zahlen (`stacked`), damit lange Namen nicht als einzige umbrechen. Gezählt werden wie oben im Fach nur aktive Karten; ausgesetzte stehen in der aufgeklappten Liste hinten.
    - Überthemen, keine Einzelbegriffe. Der Import-Prompt nennt die vorhandenen Themen; andere Schreibweisen, auch Einzahl und Mehrzahl, werden angeglichen (`sameTopic`). Beim Prüfen ist das Thema eine Zeile unter der Karte; ein neues steht dort als „Anwendungsfall, neu“ und lässt sich mit einem Tipp für alle seine Karten auf ein vorhandenes ändern. Deshalb fragt der Import nicht vorher nach „neues oder vorhandenes Thema“.
    - Im Fach: „Thema umbenennen“; der Name eines vorhandenen legt beide zusammen. ⋯ → „Themen aufräumen“ (hieß „Themen zuordnen“) fasst über einen Prompt alle Karten zu höchstens 10 Überthemen zusammen (`enoughTopics`), erst nach Ansehen der neuen Ordnung. Geändert wird nur das Thema. Bei mehr als 15 Themen mit im Schnitt unter 10 Karten, meist aus Anki, steht der Weg dorthin als eine Zeile über der Liste (`tooManyTopics`).
  - Import kennt die vorhandenen Karten (4, auf Wunsch, `knownCards`): Der Prompt enthält alle Fragen des Fachs nach Themen und verlangt nur, was fehlt. So geht die zweite Hälfte einer Vorlesung denselben Weg wie die erste.
  - „Fehlende Karten finden“ (4, auf Wunsch, Fach → ⋯, `core/check.ts`; hieß kurz „Abdeckung prüfen“, das war unklar): Alle Karten und das Material gehen mit fertigem Prompt an ein Sprachmodell. Zurück kommt ein Überblick (Thema, „alles da“/„fehlt zum Teil“/„fehlt ganz“, was laut KI gelesen wurde) und Vorschläge: fehlende Karten (höchstens 30), zwei Karten, die dasselbe fragen (`DraftCard.keeps?`, die weniger gelernte wird ausgesetzt, nicht gelöscht), fachliche Fehler, andere Wichtigkeit. 6.4 gilt: alles einzeln in „Prüfen“.
    - Ausgesetzte, Bild- und noch ungeprüfte Karten gehen mit, sonst meldet das Modell sie als Lücke.
    - Eine neue Wichtigkeit allein lässt die Karte nicht pausieren.
  - Prompts mit Material (4, `core/material.ts`): Die Vorlage bleibt unverändert, dahinter steht, was zählt: Lernziele und Klausuren vor Mitschrift vor Folien vor Skript. Sonst gilt jede Fußnote als Lücke. Eigene Hinweise statt Formular (auf Wunsch): Der Prompt endet mit „Meine Hinweise dazu“, dort tippt oder spricht man weiter, und das geht allen Regeln vor.
  - Wichtigkeit vorschlagen (4, auf Wunsch): Import und „Fehlende Karten finden“ schlagen 1/2/3 mit Beleg aus dem Material vor (`DraftCard.weight?`). Beim Prüfen ist dieser Knopf gefüllt, der Beleg steht darüber; alle drei bleiben ein Tipp.
  - „Erstellen“ statt „Import“ (4/5, auf Wunsch, `Create.tsx`): Der Reiter umfasst alle Wege zu neuen Karten und beginnt neutral, ohne vorgewähltes Fach: „Aus Skript oder Folien“ oder „Selbst schreiben“, erst danach das Fach. Vom Fach aus steht es schon fest.
    - Beim Prompt lässt sich das Fach nicht mehr wechseln, es steht in der Adresse (`#/import/<Fach>`) und im Prompt. Grund: Nach einem Wechsel stand noch „Kopiert“ da, in der Zwischenablage lag aber der Prompt des alten Fachs.
    - Jedes Fach hat seinen eigenen Stand (`engram.chat:<Ort>`, einen Tag). Wer den Weg neu öffnet, beginnt bei „Prompt kopieren“; nur nach einem Neustart der App mitten im Austausch und über „Einfügen“ unter „Erstellen“ geht es beim Einfügen weiter. Karten aus einer abgebrochenen Antwort gehen nie verloren.
    - Ausweg: Zurück-Pfeil, nach „Prompt kopieren“ auch „Abbrechen“. Was aufs Prüfen wartet, steht unter „Erstellen“ mit „Prüfen“.
  - Karten, die haken (`slippingCards`, auf Wunsch): nach mindestens 7 Tagen Abstand mindestens 2-mal und bei mindestens jeder fünften solchen Wiederholung vergessen, gezählt aus dem Verlauf seit der letzten Bearbeitung bzw. „Passt so“. Fehler aus der Anfangszeit zählen nicht. Eine leise Zeile auf dem Abschluss-Screen, ein Hinweis im Editor, ein Filter im Fach; nie rot, nie als Zähler auf dem Dashboard.
  - Ausgesetzte Karten ansehen (5, auf Wunsch): Filter „Ausgesetzt (N)“ im Fach. Karten, deren Teile gelernt werden (`splitUp` in `core/siblings.ts`), stehen hinten mit „aufgeteilt“, vorn die übrigen: zurückgestellte, zusammengelegte und aus Anki. Aus dem Editor geht es immer dorthin zurück, wo die Karte geöffnet wurde; der Filter bleibt.
  - Quelle (5): Beim Lernen ausgeblendet (nur „Erklärung ›“, falls vorhanden); in Prüfen und im Editor bleibt sie sichtbar.
  - Dashboard (5): Auf der Fachkarte ruhig mit Klausur „Am Klausurtag abrufbar: mit Lernen etwa 95 %, ohne 78 %“ (auf Wunsch, `forecastLabel`; vorsichtige Prognose mit 5 Lerntagen pro Woche). Bringt das Lernen weniger als 5 Punkte, steht nur der eine Wert. Ohne Klausur „Sicher gelernt: N Karten“ (Stabilität ≥ 21 Tage und jetzt R ≥ 0,8).
  - Installierte App im Vollbild (`display: fullscreen`, `viewport-fit=cover`, die Seite hält per `env(safe-area-inset-*)` Abstand zu Kamera-Aussparung und Rändern): keine hellen Systemleisten im Dunkelmodus. Die Leistenfarbe folgt schon beim Start der gewählten Darstellung (`main.tsx`), die feste Farbe im Manifest ist dunkel wie in den anderen eigenen Apps. Backup per Teilen-Menü (z. B. Google Drive) mit einem Tipp vom Dashboard.
  - Fortschrittslinie im Sprint (5): sitzt in der Kopfzeile neben ⋯ (nicht am Bildschirmrand) und bewegt sich nur mit einer Antwort, nie von selbst – Zeitdruck stört das Abrufen. Sie zeigt genau, was geschafft ist (auf Wunsch, `roundProgress`): Karten bisher von allen, die noch kommen, wiederkehrende eingerechnet; bei Runden nach Minuten zählt die verbrauchte Lernzeit, wenn sie weiter ist. Keine Schätzung, kein geschönter Start. „Alle durchgehen“ beginnt nach einer Pause nicht bei 0; nicht gewusste Karten zählen dann wieder als offen, wie in „noch N“.
  - Schrift: nichts unter 13 px; Textfelder wachsen mit dem Inhalt.
  - Kontraste: Text ≥ 4,5:1, bedeutungstragende Umrisse (`--line-strong`) ≥ 3:1 in Hell und Dunkel, geprüft per Test.
  - Umsetzung UX-Leitfaden §6 (Dez. 2026, auf Wunsch; Prüfbericht `docs/UX-PRUEFUNG.md`):
    - Wenn-dann-Plan: `Settings.studyCue?`, `studyCueAsked?`; einmalige Frage nach der ersten Session, danach eine ruhige Zeile „In der Bahn: eine Runde“ auf der Startseite; änderbar in den Einstellungen.
    - Wochenrhythmus (5) zählt die Kalenderwoche Mo–So (Lerntage ab 4:00) statt der letzten 7 Tage – jeder Montag ist ein Neustart (Fresh Start), innerhalb der Woche Zielgradient. Kommende Tage blass, nie „verpasst“.
    - Lernbilanz unter Einstellungen → Erweitert: tatsächliche Trefferquote vs. Ziel 0,9 (ab 30 Wiederholungen), Lerntage/Woche, Minuten/Lerntag, Anteil hakender Karten. Keine Punkte, kein Ranking.
    - Rückkehr: Abschluss nach Re-Entry „Schön, dass du wieder da bist.“
    - Keine tägliche Erinnerung: ohne Server nicht zu einer festen Zeit zuverlässig; der Wenn-dann-Plan ersetzt sie.
    - Kein „Vorab raten“ (Material kommt erst nach der Vorlesung) und keine Pause nach überraschenden Fehlern („Noch nicht“ fällt erst nach dem Lesen der Antwort) – ausprobiert und auf Wunsch wieder entfernt.
  - Kein Stichwort-Feld vor dem Aufdecken (5, auf Wunsch): ungenutzt und auf dem Handy mühsam; verdeckter Abruf (innerlich festlegen) wirkt fürs Behalten so gut wie geschriebener (Smith, Roediger & Karpicke 2013). Die 1,5-s-Verzögerung von „Antwort zeigen“ bleibt.
  - Anki-Import (4, auf Wunsch): Erstellen → ⋯ → „Aus Anki übernehmen“ liest `.apkg`/`.colpkg` (neues und altes Format) und den Textexport.
    - Anki-Karten gehen **ohne Prüf-Schritt** direkt in die Fächer: Es sind eigene, schon gelernte Karten, keine KI-Rohkarten (6.4 bleibt für KI-Karten bestehen).
    - Lernstand (S, D, Fälligkeit), Verlauf und Aussetzung wie in Anki; fehlt der FSRS-Zustand, wird der Verlauf mit ts-fsrs nachgerechnet. Tag `Klausurfrage` → Gewicht 3, sonst 1. Oberster Stapel = Fach, Unterstapel bzw. kleine Kopfzeile = Thema.
    - `Card.ankiKey?` (Notiz-GUID#Karte): Ein zweiter Import ergänzt neue Karten und in Anki geänderte Texte; Lernstand und eigene Korrekturen in der App bleiben (`ankiHash?` = Text beim letzten Import). Kam eine Karte zuerst nur als Text, holt das Stapelpaket Lernstand und Bilder nach, solange sie hier noch nicht gelernt wurde.
    - FSRS-Parameter des meistgenutzten Stapelprofils werden übernommen, außer die App hat schon selbst nachjustiert. Ab 1000 Bewertungen wird gleich nachjustiert.
    - Lückentext = Frage mit Lücke, Antwort = nur die Lücke. Bildverdeckung = zwei fertige Bilder; beim Aufdecken wird das Bild an Ort und Stelle ersetzt. Kein neuer Kartentyp.
    - Tabelle `media` (Dexie v2) für Bilder (> 200 KB auf ≤ 1600 px WebP); Backup-Version 2 enthält sie, Version 1 bleibt lesbar.
    - Abhängigkeiten: `sql.js` (SQLite lesen), `fflate` (ZIP), `fzstd` (Zstandard im neuen Anki-Format) – nur beim Import geladen, WASM nicht vorab gecacht.
    - Test-Dateien enthalten nur erfundene Inhalte, nie eigene Karten (öffentliches Repo).
  - Lückentext und Bildverdeckung selbst anlegen (auf Wunsch): „Selbst schreiben“ → Lückentext (Satz tippen, Wörter antippen; je Lücke eine Karte) oder Bild verdecken (Bild wählen, Flächen ziehen; je Fläche eine Karte). Ergebnis sind normale Karten, kein neuer Kartentyp und keine Syntax zum Lernen. Bilder gehen auch in normale Karten (Symbol im Textfeld).
  - Geschwisterkarten (3.6/3.7): Karten aus demselben Satz oder Bild (`noteId?` bzw. Anki-Notiz) verraten sich gegenseitig die Lösung. Eine Session nimmt deshalb zuerst eine Karte je Notiz und hält Geschwister ≥ 5 Karten auseinander, wo möglich; auf einen anderen Tag verschoben wird nichts. Gilt vor der Regel „3 Karten desselben Themas am Stück“.
  - Platzierung nach Häufigkeit (5, auf Wunsch): „Aus Anki übernehmen“ (ein- bis zweimal überhaupt) steht im ⋯-Menü von „Erstellen“ und nur als sichtbare Zeile, solange die App leer ist; die Anleitung ist nach dem ersten Anki-Import zugeklappt. Einstellungen: Backup als erste Zeile nach der Lernzeit, Speicher-Status darin, „Backup einspielen“ nur als Text-Button. Tabelle in `docs/UX-LEITFADEN.md` §6.
  - Klausurdatum (5): nicht mehr im ⋯-Menü, sondern als antippbare Zeile unter dem Fachnamen. Pro Fach einmal gefragt: Datum, „Noch nicht bekannt“ oder „Keine Klausur“ (`Deck.examStatus?: 'unknown' | 'none'`), danach nie wieder von selbst. Auf der Startseite weist höchstens eine ruhige Zeile darauf hin, und nur, wenn dort sonst nichts ansteht.
  - Klare Schriftrollen (5, auf Wunsch, nach CRAP: Kontrast, Wiederholung, Ausrichtung, Nähe): Gabarito (für eine Lernplattform gezeichnet, OFL) nur für Überschriften, Namen und Kennzahlen; Atkinson Hyperlegible Next für alles, was man liest. Beide lokal, offline. Nur diese Rollen: `headline` (40 px, eine pro Screen), `value` (20 px, Namen und Kennzahlen), Fließtext 16 px, Erklärendes 14 px gedämpft; Navigation 13 px. Zwei Textfarben (`ink`, `muted`; `faint` nur für Platzhalter). Jede Kennzahl auf dem Abschluss nutzt `Stat` (Bezeichnung, Wert, Detail).
  - Wörter statt Zeichen (5, auf Wunsch): in der Oberfläche kein „·“, „≈“, „→“ oder „✓“, sondern Komma, „etwa“, „vorher 71 %“. Auch kein Gedankenstrich als Füllung: Komma oder neuer Satz (gilt auch für die Texte aus 3.5 und 3.7).
  - Einheitliche Wörter in allen eigenen Apps (auf Wunsch): „Sicherung“ statt „Backup“ (speichern, laden), „Darstellung“ mit Automatisch/Hell/Dunkel. Fehler nennen, was zu tun ist; technische Einzelheiten nur in der Konsole.
  - Abschluss (5, auf Wunsch): Die Fachkarte gleitet herein, die Kurven steigen in 0,9 s von vorher auf nachher, der Prozentwert zählt mit. Länger als 250 ms, weil es einmal am Ende der Session den eigenen Fortschritt zeigt; keine Deko (6.6), im Sprint bewegt sich weiterhin nichts. Seitenwechsel blenden in 160 ms über. `prefers-reduced-motion` schaltet alles ab.
  - Updates (1): Eine neue Version wartet (`registerType: 'prompt'`, `src/ui/updates.ts`) und übernimmt nur im Hintergrund auf einer ruhigen Seite oder beim nächsten Start, nie im Sprint. Alle Screens werden gleich nach dem Start geladen (`screens.ts`); `SafetyNet` zeigt bei Fehlern einen Ausweg statt einer leeren Seite.
  - Karte in der Runde bearbeiten (3.4, auf Wunsch, `src/ui/paused.ts`): Speichern, Zurück und Löschen führen in dieselbe Runde zurück, mit Fortschritt, Zeit und offener Antwort. Gelöschte, ausgesetzte oder verschobene Karten fallen aus der Runde. Wer woanders hingeht, beendet sie.
  - Karten verbessern (4, auf Wunsch): Fach → ⋯ → „Karten verbessern“ gibt vorhandene Karten mit fertigem Prompt an ein Sprachmodell (Chat oder eigener Gemini-Key) und holt Vorschläge zurück (`core/improve.ts`). Alle Karten auf einmal (höchstens 300), die schwierigsten zuerst, auf Wunsch nur die, die haken; keine Portionen, weil man dabei den Überblick verliert. Bricht eine lange Antwort ab, bleiben die vollständigen Karten liegen, bis der Rest nach „weiter“ eingefügt ist (auch im normalen Import). Karten mit Bild bleiben außen vor, weil das Modell sie nicht sieht.
    - So wenig ändern wie möglich (auf Wunsch, nachdem aus einem Fach doppelt so viele Karten wurden), aber ohne feste Obergrenze. „vergessen“ steht nur bei Karten, die haken (Regel dort); das entscheidet die App, nicht das Modell. Aufgeteilt wird nur, was wirklich Verschiedenes abfragt, in höchstens 3 Teile. Definitionen bleiben wörtlich; ein Verdacht kommt als „(prüfen)“ zurück.
    - Geprüft wird nur, was sich ändert: Der Prompt verlangt nur wirklich bessere Karten, und Vorschläge, die sich bloß in Satzzeichen, Anführungszeichen, Leerzeichen oder Fettung unterscheiden, fallen weg (`worthChecking`). Kein „Alle übernehmen“ wegen 6.4.
    - ⋯ → „Übrige Vorschläge verwerfen“ (auf Wunsch, `discardSuggestions`): verwirft mit Rückfrage alle wartenden Vorschläge zu vorhandenen Karten, im Fach nur die des Fachs. Neue Karten bleiben, ebenso die restlichen Teile einer Karte, von der schon ein Teil übernommen wurde, sonst ginge Inhalt verloren.
    - Welche Karten (auf Wunsch): „Alle N“, „Hakt immer wieder“ oder „Mit ausgesetzten“. Ausgesetzte gehen als „pausiert“ mit; zurück kommt nur, was wichtig ist und keine gelernte Karte abdeckt, sonst wären aufgeteilte Karten wieder doppelt. Übernehmen nimmt so eine Karte wieder ins Lernen auf. Keine Erklärtexte dazu (auf Wunsch).
    - 6.4 gilt: Jeder Vorschlag landet in „Prüfen“, neu oben, bisher darunter, mit Grund. Nichts wird ungesehen überschrieben (`DraftCard.revises?`, `split?`, `why?`).
    - Umformuliert (ein Eintrag je id): Lernstand, Verlauf, Gewicht und eigene Notiz bleiben, weil dasselbe Wissen gefragt ist. Zählt wie eine eigene Bearbeitung (Lapses ab da neu).
    - Aufgeteilt (mehrere Einträge je id): Die Teile sind neue Fragen und starten neu, mit dem Gewicht der alten Karte und als Geschwister. Die alte Karte wird ausgesetzt, nicht gelöscht: Verlauf und Anki-Bezug bleiben.
    - Karten reisen mit den ersten 8 Zeichen ihrer id. So passt die Antwort auch nach einem Neustart der App und auch, wenn sie im normalen Import eingefügt wird.
  - Alle durchgehen (3.7, auf Wunsch): Im Fach steht immer „Alle N durchgehen“ (Session-Art `all`, `buildFullRound`): jede aktive Karte einmal, die unsichersten zuerst, egal ob fällig oder schon sicher. Der Plan schlägt vor, der Nutzer entscheidet. Unterbrechen geht jederzeit; der Rest der Runde bleibt bis zum Ende des Lerntags (`src/ui/round.ts`). Ab 2 Tage vor der Klausur bietet auch die Startseite es an, und das Fach verschwindet dort nicht mehr, nur weil laut Modell alles sitzt.
  - Gewicht abgeschwächt (3.3/3.5, auf Wunsch): „Normal“ / „Wichtig“ / „Sehr wichtig“ zählen 1 / 1,5 / 2 statt 1 / 2 / 3 (`importance` in `core/priority.ts`), in Reihenfolge und angezeigtem Klausur-Abruf gleich. Grund: In der Simulation (177 Karten, knappe Zeit) kamen sehr wichtige Karten zwei- bis viermal so oft; die normalen verloren mehr Abruf, als die wichtigen gewannen. Die Regel „Gewicht 3 spätestens 5 Tage vorher“ bleibt.
  - Register statt Kästen (5, auf Wunsch): keine umrandeten Kästen als Abschnitte. Einstellungen: oben die Lernzeit auf der Karte, darunter Zeilen (`Row`): links der Name, rechts der aktuelle Wert, Tippen öffnet nur die Bedienung, immer nur eine offen. Der Wert erklärt die Zeile; ein Satz steht nur dort, wo ohne ihn etwas schiefgehen kann (Backup, Gemini-Key). Formulare liegen direkt auf der Seite.
  - Karten schreiben und prüfen auf der Karte (4/5, auf Wunsch): „Neue Karte“ und „Prüfen“ zeigen eine Karteikarte mit Reiter (`IndexCard`) statt eines Formulars. Geschrieben wird auf Linien, nicht in Kästen (`inputClass`, gilt überall). Die Reiter sind die Kartenarten: Frage, Lückentext, Bild, bei MINT auch Methode und Lösungsweg. Wichtigkeit, Notiz, Quelle, Thema und Fach sind Zeilen darunter.
    - Kernbegriff per Stift-Symbol markieren (`core/strong.ts`) statt Hinweis auf `**…**`. Die Vorschau erscheint von selbst unter dem Text, aber nur, wenn er mit Formel oder Markierung anders aussieht; der Schalter „Bearbeiten/Vorschau“ entfällt.
    - Import und „Karten verbessern“ ohne nummerierte Schritte: Der Hauptknopf ist immer der nächste Schritt, erst „Prompt kopieren“, danach „Antwort einfügen“ (`useChat`, einen Tag gemerkt, falls Android die App im Chat beendet). Das Fach steht groß oben, zum Ändern antippen.
    - Prüfen: „Übernehmen als Normal / Wichtig / Sehr wichtig“ oder „Verwerfen“, damit klar ist, dass der Tipp übernimmt.
  - Textprüfung (5, auf Wunsch, Dez. 2026): Kein Satz ohne Information („Gut gemacht“, „Bereit für heute?“, „Kurz durchatmen“ sind weg), Begriffe sagen, was gemeint ist („Wann du lernst“ statt „Lernmoment“).
    - Der Abruf am Klausurtag nennt auf dem Abschluss „ohne weiteres Lernen“, weil die Startseite denselben Tag mit Weiterlernen zeigt und beide Zahlen sich sonst widersprechen.
    - Im Fach führt ein Knopf „Karten erstellen“ zu beiden Wegen. Gefüllt ist er nur in einem leeren Fach, sonst ist „Alle durchgehen“ die Hauptaktion.
    - Nur noch ein Knopf für die Sicherung: Am Handy führten beide zum selben Download.
    - Gleiches heißt gleich: In der Oberfläche immer „Runde“ (starten, beenden, geschafft), nie „Sprint“ oder „Block“; diese Wörter stehen nur noch hier und im Code. „Frage“ und „Antwort“, nicht „Lösung“ (nur „Lösungsweg“). Das Feld `explanation` heißt überall „Erklärung“, nicht „Notiz“. „Hakt immer wieder“ auch als Filter, „Klausur“ statt „Test“, „Sicherung speichern“ an jeder Stelle.
  - Verlässlichkeit (3/7, auf Wunsch, Dez. 2026, `src/db/__tests__/reliable.test.ts`): geprüft mit einem simulierten Lerner über Monate, der den echten Plan und die echte Datenbank benutzt.
    - Fällig ist ein Lerntag, keine Uhrzeit (`isDue`): Was abends gelernt wurde, ist am fälligen Tag schon morgens dran. Vorher kamen kurze Abstände im Schnitt einen halben bis ganzen Tag zu spät, wenn die Lernzeit wechselte. Schritte von Minuten behalten ihre Uhrzeit.
    - Kommt die App zurück auf den Bildschirm, rechnen Startseite und Fach neu (`useReturns`); sonst stand morgens noch „Heute geschafft“ von gestern.
    - Jede Antwort gilt erst als gespeichert, wenn sie auf dem Speicher liegt (`chromeTransactionDurability: 'strict'`). Scheitert das Schreiben, sagt es jede Seite gleich (`Failed`), und die Karte bleibt stehen.
    - Eine Sicherung wird beim Erstellen einmal zurückgelesen; ließe sie sich nicht laden, gilt sie nicht als gespeichert.
    - Der Verlauf zieht mit, wenn eine Karte das Fach wechselt. War die Handyuhr einmal voraus, blockiert das keine Karte.
    - Die Klausur-Prognose rechnet die Zeit für wiederkehrende „Noch nicht“-Karten mit; bei knapper Zeit lag sie vorher etwa 5 Punkte zu hoch.
  - Klares Ende und klares Extra (3.4/3.7/5, auf Wunsch, Dez. 2026, `DayGoal`): Startseite und Abschluss zeigen dieselben drei Zeilen: „Empfohlen: noch 10 Min.“, ein Balken, „Etwa 40 Karten, davon 3 neu“. Danach „15 Min. gelernt“ und „Alles Weitere ist extra.“, später „davon 5 extra“. Grund: Der Rest des Tagesziels wurde berechnet, stand aber nirgends; man wusste nicht, wann Schluss ist. Fortschritt zum Ziel zu sehen hilft beim Dranbleiben (Harkin et al. 2016, d = 0,40, meist Gesundheitsziele). Ob mehr oder weniger Zahlen besser motivieren, ist nicht gut belegt; deshalb eine Zahl und ein nächster Schritt.
    - Der Startknopf sieht für die Extra-Runde genauso aus wie sonst, nur das Wort ändert sich: „Extra-Runde starten (3 Min.)“ (auf Wunsch; vorher war er nur umrandet, das wirkte wie abgeraten). Dass das Empfohlene geschafft ist, sagen Überschrift, voller Balken und „Alles Weitere ist extra.“. Auf dem Abschluss bleibt „Fertig für heute“ gefüllt, „Extra-Runde starten“ steht umrandet darunter.
    - Fächer im Wochenrhythmus (auf Wunsch, `weekDecks`, `WeekDots`): Jeder gelernte Tag zeigt die Farben der Fächer, die an ihm dran waren, bei mehreren in Streifen. Darunter „Heute 1 von 2 Fächern“, erst ab der ersten Karte und nur bei mehr als einem Fach. Gezählt werden Fächer, in denen heute etwas ansteht oder schon gelernt wurde, unabhängig von der verbrauchten Lernzeit, damit die zweite Zahl über den Tag gleich bleibt. Ist nur noch eines übrig, steht auf der Startseite sein Name dabei: „Heute 1 von 2 Fächern, offen: Statistik“ (auf Wunsch), auch nach „Heute geschafft.“, denn das meint die empfohlene Lernzeit, nicht alle Fächer. Nur eine Feststellung, keine Aufforderung.
    - Eine Extra-Runde sagt, woraus sie besteht: „6 fällig, 3 neu, 1 vorgezogen“. Nie als Rückstand, nie rot.
    - Empfohlen sind so viele Minuten wie eingestellt, oder weniger, wenn nicht so viel ansteht.
    - Im Fach steht zuerst dieselbe Runde wie auf der Startseite, mit denselben Worten: „Runde starten (5 Min.)“ oder „Extra-Runde starten (3 Min.)“, darunter „Alle N durchgehen (1,5 Std.)“.
    - Die Minuten der nächsten Runde stehen auf dem Startknopf („Runde starten (3 Min.)“) statt als eigene Zeile darüber: eine Angabe weniger, und sie steht dort, wo man entscheidet.
  - Letzte Antwort zurücknehmen (3.6, `src/ui/lastStep.ts`, `undoAnswer`): Pfeil neben ⋯, auch auf dem Abschluss, beliebig viele Schritte innerhalb der Runde, auch für „Karte aussetzen“. Lernstand, Verlauf, Minuten und Fortschritt sind danach wie vorher, die Karte liegt aufgedeckt da. Grund: Ein Vertipper verfälschte sonst den Abstand für Wochen.
  - Einstellungen als Zahnrad oben rechts auf „Heute“ statt in der Navigation (5, auf Wunsch): selten gebraucht, nahm aber ein Viertel der Daumenzone ein. Gleicher Platz wie in Klarheit; zurück geht es mit dem Pfeil. Unten bleiben Heute, Fächer, Erstellen.
  - „Fehlende Karten finden“ und „Karten verbessern“ stehen auch unter „Erstellen“ (4/5), sobald ein Fach Karten hat; vorher waren sie nur im ⋯-Menü eines Fachs zu finden.
  - Nichts ändert sich still (gilt für alle eigenen Apps, auf Wunsch): Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf oder in der Rückmeldung.
  - Welches Fach als Nächstes (3.3/3.4, auf Wunsch geprüft, Dez. 2026, `byBenefit` in `plan.ts`): Vorn steht das Fach, dessen nächste Runde am meisten Abruf für seinen Klausurtag bringt (derselbe `gain` wie innerhalb eines Fachs), ohne Klausur für in 30 Tagen. Startseite, „Weiter“ und „Etwa N Karten“ nutzen dieselbe Reihenfolge. Vorher zählte nur das Datum, und „Weiter“ blieb im selben Fach: Bei gleichem Klausurtag bekam ein Fach fast die ganze Zeit. Simulation über 40 Tage mit 15 Min. am Tag und vielen neuen Karten: 97 und 79 % vorher, jetzt beide 94 %. Im Endspurt geht die Klausur vor; ein Fach, dessen Klausur vorbei ist, kommt zuletzt.
    - Ebenfalls simuliert und nicht gebaut, weil es nichts bringt: Obergrenze für neue Karten vor Klausuren, fester Wechsel zwischen den Fächern. Fällige Karten werden nicht zusätzlich nach Themen gemischt: Bei Texten und Wörtern ist der Nutzen nicht belegt (Brunmair & Richter 2019).
  - Ein Zeitpunkt für alle Abruf-Werte (5, auf Wunsch geprüft): Kurven, Abschluss und Themen nennen denselben Tag, die Klausur oder in 30 Tagen (`deckHorizon`), immer mit neuen Karten als 0. Bei den Themen stand vorher der Abruf von heute, und der liegt fast überall bei 90 %, weil Karten genau dann wieder drankommen; schwache Themen waren nicht zu erkennen. „Morgen empfohlen“ auf dem Abschluss rechnet wie „Empfohlen“ auf der Startseite, mit neuen Karten.
  - Im Fach ist „Klausur“ eine Zeile wie alle anderen, die sich aufklappen lassen (`Row`). Ein Strich unter dem Wochentag markiert heute; vorher sah heute aus wie ein vergangener Tag. „Weiter mit Statistik“ trägt die Farbe von Statistik.
  - Abgleich mit einer Recherche zu Lern-Apps (3/5, auf Wunsch, Dez. 2026; alle 15 Prüfpunkte mit Zahlen in `docs/UX-PRUEFUNG.md`):
    - Wechselnde Abfolge (`mixNearby`): Fällige Karten tauschen in Zehnergruppen die Plätze, bei jeder Wiederholung neu. Vorher stand bei 17 bis 45 % der Karten dieselbe davor wie beim letzten Mal; dann verrät die Abfolge die Antwort. Die Priorität bleibt, weil nur innerhalb der Gruppe getauscht wird. Der Start nach einer Pause (3.5) behält seine Reihenfolge.
    - Heute gewusst heißt heute fertig (3.4): Was zuletzt mit „Gewusst“ beantwortet wurde, kommt erst an einem anderen Tag wieder, außer im Endspurt und bei „Alle durchgehen“. Vorher machte der 10-Minuten-Schritt von FSRS aus „Heute geschafft.“ nach zehn Minuten wieder „Runde starten“ mit denselben Karten. „Noch nicht“ kommt weiter am selben Tag.
    - Erklärung nach einem Fehler: Kommt eine Karte in derselben Runde wieder, ist ihre Erklärung beim Aufdecken schon offen. Sonst weiter erst per Tipp (5).
    - Lernbilanz: „Tatsächlich gewusst“ steht neben dem, was FSRS für genau diese Wiederholungen erwartet hat, nicht neben 90 %. Wer oft „Alle durchgehen“ nutzt, sah sonst 97 %, obwohl von den fälligen Karten nur 84 % saßen.
    - Geprüft und nicht gebaut, weil es nichts bringt: eigene FSRS-Werte je Fach, FSRS-7, andere Reihenfolge bei Rückstand, Streuung der Termine, „Sicher/Unsicher“ vor dem Aufdecken, Erklärtexte zum Lernen.
