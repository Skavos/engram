# AGENTS.md – Recall

Persönliche Lern-App (Android-PWA, GitHub Pages) für **einen** Nutzer. Oberfläche deutsch, Code und Kommentare englisch.

- **App-Name:** Recall, früher Engram. Repo, URL, IndexedDB-Name `engram` und Format der Sicherung `engram-backup` bleiben unverändert, damit Installation und Daten erhalten bleiben.
- **Live-URL:** https://skavos.github.io/engram/ (`base: '/engram/'` in `vite.config.ts`, ebenso `scope` und `start_url` im Manifest)
- Die Nummern der Abschnitte 0 bis 10 nie ändern: Der Code verweist mit „§“ darauf.

## Leitidee
**Jede Minute zahlt auf die nächste Klausur ein, und man lernt gern.** Recall soll sich gegenüber Anki lohnen: gleich gut geplant, aber ruhiger, schneller und auf den Klausurtag ausgerichtet. Entschieden wird nach Lernpsychologie.

## Recall: was der Nutzer will
- **So einfach und verlässlich wie Anki, nur etwas besser:** jeden Tag die Karten in einem Zug durchgehen, ohne etwas einzustellen oder zu verwalten. Beim Lernen nur zwei Antworten und eine Linie: keine Kartenzahl, kein „kommt in N Tagen“, kein Aufdecken durch Tippen auf die Karte (gefragt, abgelehnt).
- **Die Menge wie in Anki, lieber mehr als weniger:** alles, was heute dran ist, höchstens 200 Karten am Tag wie in Anki. Begrenzt wird nach Karten, nicht nach Zeit: Wer das Handy liegen lässt, verliert nichts. Zeit steht nur in der Statistik.
- **Nichts belohnt „Gewusst“:** Beide Antworten sind gleich leicht, gleich auffällig und bewegen dasselbe. Ausgewertet wird der Tag, nicht die Runde. Bewegung darf zeigen, dass gelernt wurde, nie wie gut.
- **Was nicht sitzt, kommt wieder**, bis es sitzt. „Alle N durchgehen“ geht immer: Recall schlägt vor, der Nutzer entscheidet.
- **Klares Ende, klares Extra.** Jede Antwort lässt sich zurücknehmen, jede Karte in der Runde bearbeiten.
- **Karten verbessern mit so wenig Änderungen wie möglich**, Definitionen bleiben Wort für Wort.
- **Nachsehen können, woran es liegt** (Karten, Tag, Lernmenge), und was klappt, was nicht und was er benutzt (Auswertung), aber nicht aufgedrängt.
- **Sehr aufgeräumt und ohne komische Begriffe:** „weißt du etwa 95 %“ statt „abrufbar“, „immer wieder vergessen“ statt „hakt“. Neues ersetzt etwas.
- **Den Karteikasten mag er**, also nicht umbauen: Reiter, Knöpfe aus Pappe, Zeilen statt Kästen.

## Zusammenarbeit (in allen Apps gleich)
- **Vor jeder Änderung: lohnt sie sich?** Gilt auch, wenn der Nutzer sie selbst vorschlägt, und für eigene Vorschläge. „Never change a running system“: Was läuft, bleibt, wenn der Nutzen nicht klar größer ist.
  1. **Zweck:** Hilft sie dem, wofür die App da ist, oder schadet sie ihm?
  2. **Risiko:** Was könnte dabei kaputtgehen (Daten, Bedienung, Offline, Updates)?
  3. **Aufwand:** Lohnt sie sich, obwohl die App dadurch komplexer wird? Geht es einfacher oder ganz ohne?

  Spricht etwas dagegen: erst kurz und ehrlich sagen und eine Empfehlung geben, dann den Nutzer entscheiden lassen. Spricht nichts dagegen: einfach machen, ohne Rückfrage.
- **Eigenes Urteil:** Nicht sofort zustimmen. Bei einem Einwand neu prüfen und begründen, auch wenn das Ergebnis „bleibt so“ heißt. „Entscheide du“ heißt: entscheiden und kurz begründen.
- **Fertig ist eine App**, wenn man sie gern öffnet, alles gleich findet, ihr vertraut und nicht mehr über sie nachdenkt. Das dann auch sagen und nicht von selbst den nächsten Umbau vorschlagen.
- **Belege vor Gefühl:** Studien und Messungen entscheiden, mit Quelle und ehrlicher Grenze. Vorher in `docs/ENTSCHEIDUNGEN.md` nachsehen: Verworfenes nicht wieder vorschlagen.
- **Nichts ungefragt entfernen:** Funktionen und gewohnte Abläufe erst nach Rückfrage streichen. Geht es um Logik oder Bedienung, bleibt das Aussehen.
- **Verlass geht vor:** Daten gehen nie verloren, alte Sicherungen bleiben lesbar, alles läuft offline. Speicherformate nur erweitern.
- **Firefox für Android:** Dort laufen die Apps, als Symbol auf dem Startbildschirm. Nichts darf nur in Chrome gehen. Wurde nur mit Chromium geprüft, das dazusagen.
- **Diktierte Nachrichten:** Namen und Fachwörter kommen oft falsch an. Sinngemäß verstehen, die Deutung kurz nennen, nur bei echter Unklarheit fragen.
- **Antworten an den Nutzer:** deutsch, kurz, einfache Wörter. Immer sagen, was geprüft ist und was nicht (das echte Handy meist nicht).
- **Sichtbare Änderungen** erst als Bild zeigen (hell, dunkel, kleines Handy), wenn sie mehr als eine Kleinigkeit sind. Geht es um Geschmack oder Logik: ein paar Entwürfe mit Empfehlung und wenige Fragen zum Antippen.
- **Git:** Oft arbeiten mehrere Chats gleichzeitig. Vor dem Anfangen und vor jedem Push `git fetch` und `origin/main` zusammenführen, nie überschreiben, nie force-push. Ein Push auf `main` geht sofort aufs Handy: nur, wenn der Nutzer es in diesem Chat erlaubt hat. Danach den Lauf in GitHub Actions abwarten und Bescheid sagen, wenn es online ist. Commits deutsch: was sich ändert und warum.
- **Öffentliches Repo:** nie echte Daten, Namen, Adressen (auch nicht von Nextcloud oder Worker), Schlüssel oder Persönliches aus Chats in Code, Tests, Bildern oder Doku.
- **Doku mitziehen:** Ändert sich eine Regel, hier den alten Satz ersetzen, keinen zweiten anhängen. Gründe und Verworfenes gehören nach `docs/ENTSCHEIDUNGEN.md`. Diese Datei bleibt unter 200 Zeilen.

## Aussehen und Texte (in allen Apps gleich)
- **Kein KI-Look, der wichtigste Wunsch:** keine Floskeln, keine Erklärtexte zur Oberfläche, keine Verläufe, Schatten, Pillen, Kästen um alles oder farbigen Balken links, keine Allerweltsschrift, kein Creme mit Terrakotta, kein Lila. Das Aussehen kommt aus der Sache der App: eigen, aber schlicht und ruhig.
- **Gleiches gleich, Verschiedenes verschieden**, im Aussehen und in den Wörtern. Jede Funktion hat genau einen Platz und einen Namen.
- **SEEV** (Salience, Effort, Expectancy, Value): Häufiges und Wichtiges auffällig und nah am Daumen, Seltenes weiter weg oder zugeklappt, alles dort, wo man es erwartet. **CRAP** (Contrast, Repetition, Alignment, Proximity) für die Anordnung.
- **Nicht überladen:** eine gefüllte Hauptaktion je Seite, höchstens ein Hinweis, nichts zweimal sagen, kein Scrollen wegen ein paar Punkten. Aber nie etwas verstecken, das der Nutzer geplant oder eingetragen hat.
- **Nichts ändert sich still:** Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf oder in der Rückmeldung. „Rückgängig“ statt Rückfrage. Nichts taucht plötzlich auf oder verschwindet, ohne dass man sieht, warum.
- **Keine Verwaltung:** Die App schlägt vor, der Nutzer wählt. Wenige Begriffe, keine Frage, die die App selbst beantworten kann, kein Druck durch etwas, das gerade nicht geht.
- **Belohnen statt bestrafen:** keine Tages-Serien, keine Münzen, kein Schuldgefühl, nie Rot für Versäumtes. Nichts beschönigen und nichts behaupten, was nicht stimmt.
- **Texte:** kurz, alltägliches Deutsch, keine halben Übersetzungen, kein Zuspruch. Wörter statt Zeichen: keine „→“, „…“, „·“, „✓“ und keine Gedankenstriche in der Oberfläche.

## 0. Kontext
- **Ein einziger Nutzer**, ein Android-Handy, privat. Keine Accounts, kein Backend, kein Multi-User.
- Fächer: Theorie (z. B. Psychologie) **und** Mathe/Informatik (KI-Studium). Karten brauchen deshalb Markdown + LaTeX.
- In < 1,5 s auf Karte 1.

## 1. Stack (nicht ändern ohne Rückfrage)
- **Vite + React + TypeScript (strict) + Tailwind**, **vite-plugin-pwa** (offline, installierbar, Vollbild), **Vitest**
- **Dexie** (IndexedDB) für alle Daten, **Zod** für alles, was von außen kommt
- **ts-fsrs** (offizielle FSRS-6-Implementierung) – **FSRS NICHT selbst implementieren**
- **KaTeX** + **markdown-it** zum Rendern von Karten, Schriften lokal
- Anki-Import (`sql.js`, `fflate`, `fzstd`) und FSRS-Optimierer nur bei Bedarf laden, ihr WASM nicht vorab cachen
- Deploy: Push auf `main` → GitHub Actions (`deploy.yml`) → GitHub Pages
- **Updates** warten (`registerType: 'prompt'`) und übernehmen nur auf einer ruhigen Seite im Hintergrund oder beim nächsten Start, nie im Sprint.

```
src/core/       # reine TS-Logik, null React-Imports; Tests in __tests__/
src/db/         # Dexie-Schema, Migrationen, Sicherung, Import-Schema
src/anki/  src/ai/  src/optimizer/   # Anki-Import, Gemini, FSRS-Nachjustierung
src/ui/         # Screens + Komponenten, Farben in tokens.css
```

## 2. Datenmodell (Kern)
- Felder stehen in `src/core/types.ts` und `src/db/db.ts`.
- Importierte Karten liegen bis zur Prüfung in der Tabelle `drafts`, nicht in `cards`.
- Zeit immer real (`Date`), nie „gespielte“ Tage.
- **Lerntag beginnt um 4:00:** Tagesziel, „heute schon gewusst“, Wochenrhythmus und Re-Entry zählen in Lerntagen. Klausurdaten bleiben Kalenderdaten.
- **Fällig ist ein Lerntag, keine Uhrzeit** (`isDue`). Nur Schritte von Minuten behalten ihre Uhrzeit.

## 3. Kernlogik (`src/core`)
1. **Scheduler:** ts-fsrs, `request_retention = 0.9`. Parameter: Standard, aus Anki übernommen oder ab 1000 eigenen Bewertungen automatisch nachjustiert, neue nur, wenn sie das eigene Vergessen besser vorhersagen.
2. **Bewertung:** „Noch nicht“ (Again) und „Gewusst“ (Good), beide Knöpfe gleich auffällig. „Mühsam gewusst“ und „Sofort gewusst“ nur, wenn unter Erweitert eingeschaltet.
3. **Klausur-Priorität (Fach mit `examDate`):** fällige und neue Karten nach
   `gain = importance * (E[R am Klausurtag | heute wiederholt] − R am Klausurtag ohne Wiederholung)`; `importance` ist 1 / 1,5 / 2 für Gewicht 1 / 2 / 3.
   - R immer mit `forgetting_curve` und der **echten verstrichenen Zeit**; `get_retrievability` rundet auf ganze Tage und taugt nicht für „Klausur morgen früh“.
   - Gewicht 3 ist spätestens 5 Tage vor der Klausur eingeführt. In den letzten 3 Tagen Karten mit R(Klausurtag) ≥ 0,94 überspringen. Am Klausurtag bleibt die Klausur bis Tagesende aktiv.
   - **Endspurt (≤ 2 Kalendertage vorher):** alle aktiven Karten mit R(Klausurtag) < 0,94, auch nicht fällige und heute schon gewusste, nach `gain`, mind. 5 Min. Abstand je Karte. Gilt für Sprint und Extra-Runde.
   - **Lernphase zuerst** (`learningRank`, mit und ohne Klausur): erst offene „Noch nicht“, dann erst einmal Gewusstes, dann der Rest. Vor Gewusstes geht nur ein Gewicht 3, das jetzt eingeführt werden muss, und Neues, wenn bis zur Klausur keine 3 Antworten je neuer Karte mehr drin sind.
   - Ohne Klausurdatum: normale FSRS-Fälligkeit.
   - **Welches Fach zuerst:** das, dessen nächste Runde am meisten Abruf bringt (`byBenefit`); im Endspurt geht die Klausur vor.
4. **Alles, was heute dran ist, höchstens `maxCards`** (voreingestellt 200 wie in Anki, der eine Regler): gezählt wird jede Karte einmal je Runde (`cardsDone`), **je Fach eine Runde in einem Zug**. Ist weniger dran, ist man früher fertig. Alle 15 Karten wird im Hintergrund neu geplant (`goalOn`), davon sieht man nichts. Nie den ganzen Rückstand zeigen. Ist nichts mehr dran oder die Grenze erreicht, ist der Tag **voll geschafft**, alles Weitere ist extra.
   - **Zeit entscheidet nichts.** Sie wird gemessen (nur sichtbar, höchstens 90 s je Karte) für die Auswertung und „Etwa 40 Min.“.
   - **Empfehlung** (`core/advice.ts`): Unter dem Regler steht, ob das reicht oder wie viele empfohlen sind (die wenigsten, die höchstens 1 Punkt unter 300 Karten liegen). Von selbst verstellt sich nichts.
   - Neue Karten ohne Klausurdatum: höchstens 20 am Tag wie in Anki, bei einer kleinen Grenze 20 % davon (mind. 5).
   - Heute gewusst heißt heute fertig, außer im Endspurt und bei „Alle durchgehen“.
5. **Re-Entry nach ≥ 3 Tagen Pause:** keine Backlog-Zahl. „Willkommen zurück, wir starten leicht.“ Erst 5 Karten mit höchstem R, danach absteigend nach `importance * (R(heute) − R(morgen))`. Diese Reihenfolge wird nicht gemischt.
6. **Session-Ablauf:** 1–2 sichere Warmup-Karten → Kernblock → offene Fehler am Ende erneut anbieten, bis jede Karte einmal gewusst ist.
   - „Noch nicht“ kommt nach 5 anderen Karten wieder, bis die Karte einmal gewusst ist, egal wie oft (auf Wunsch, wie in Anki), ohne als weitere Karte zu zählen. Bleibt sie nach einem Abbruch offen, steht sie in der nächsten Runde vorn, sobald ihr Schritt von Minuten um ist, wie in Anki und ohne Grenze pro Tag. Einmal gewusst reicht, weil sie am nächsten Lerntag wieder vorn steht (3.3).
   - Neue Konzepte: erst 3 Karten desselben Themas am Stück, danach gemischt innerhalb des Fachs, nie fachfremd. Fällige tauschen in Zehnergruppen die Plätze (`mixNearby`).
   - Geschwister (`noteId`, Anki-Notiz) möglichst ≥ 5 Karten auseinander; das geht vor der Themen-Regel.
   - Jede Antwort lässt sich in der Runde zurücknehmen (`undoAnswer`).
7. **Extra-Runden:** beliebig viele pro Tag, je 10 Karten: 1. Fällige, die nicht ins Tagesziel passten, 2. neue (mit Klausur nach `gain`, sonst nach Gewicht), 3. bald fällige mit dem niedrigsten R.
   - Heute schon Gewusstes kommt nicht nochmal dran (Ausnahme: Endspurt). R > 0,95 überspringen, das aber **nicht** als Verbot formulieren.
   - Frühe Wiederholungen ganz normal mit der real verstrichenen Zeit bewerten.
   - **„Alle N durchgehen“** steht in jedem Fach: jede aktive Karte einmal, die unsichersten zuerst, jederzeit unterbrechbar.

## 4. Karten erstellen (Active Curation)
- **Wege unter „Erstellen“:** Aus Skript oder Folien, Selbst schreiben (Frage, Lückentext, Bild), Fehlende Karten finden, Karten verbessern. Anki-Import im ⋯-Menü.
- **Mit KI:** fertigen Prompt kopieren, im Chat Material anhängen, Antwort einfügen. Mit eigenem Gemini-Key geht derselbe Prompt direkt raus. Der Key bleibt lokal: nie im Code, im Repo, in URLs oder in der Sicherung.
- **`IMPORT_PROMPT`** (`src/db/importSchema.ts`) bleibt unverändert, Zusätze werden angehängt (`core/material.ts`).
- **Kein Direktimport (6.4):** Jeder Vorschlag, auch eine Verbesserung, wird einzeln in „Prüfen“ angesehen, 10 je Block: übernehmen als Normal / Wichtig / Sehr wichtig oder verwerfen, auf Wunsch mit eigenem Satz als Erklärung. Kein „Alle übernehmen“. Übernommenes geht nach oben weg, Verworfenes nach unten (`leaving`). Ausnahme: eigene Karten aus Anki.
- **Nichts geht verloren:** Vorhandene Karten werden nie ungesehen überschrieben. Umformuliert behält Lernstand und Verlauf; aufgeteilt startet neu, die alte Karte wird ausgesetzt, nicht gelöscht.
- **Nichts doppelt:** Was es im Fach schon gibt, fällt beim Einfügen weg (`core/duplicates.ts`).
- **Themen** sind Überthemen, keine Einzelbegriffe; andere Schreibweisen werden angeglichen (`core/topics.ts`).
- Fehler beim Einfügen verständlich anzeigen. Testdaten sind erfunden, nie eigene Karten (öffentliches Repo).

## 5. UX-Regeln (alle Screens)
**Lernen**
- **Kein 3D-Flip.** Frage bleibt stehen, Antwort klappt darunter auf, Kernbegriff dezent hervorgehoben. Erklärung per Tipp, nach einem Fehler in derselben Runde gleich offen. Die Quelle steht nur in „Prüfen“ und im Editor.
- „Antwort zeigen“ wird erst nach 0,7 s voll aktiv (vorher liegt der Knopf gedrückt und gedimmt da). Ein zu früher Tipp zählt und öffnet dann von selbst. In den ersten 0,4 s nach dem Aufdecken bewertet ein Tipp nicht.
- Im Sprint liegt eine Karteikarte mit dem Reiter des Fachs auf der Seite: keine Navigation, kein Timer, nur eine Fortschrittslinie, die sich nur mit einer Antwort bewegt. Die Karte geht bei jeder Antwort gleich nach oben weg, sonst bewegt sich nichts. Bildschirm bleibt an.
- **Vorzeitig beendet** heißt „Runde beendet.“, nicht „geschafft“. „Weiter (N Karten)“ holt genau den Rest dieser Runde, offene „Noch nicht“-Karten eingeschlossen.
- **Zwischen zwei Fächern** steht nur, was heute noch übrig ist, und „Weiter (N Karten)“: keine Kurven, keine Prozente, nichts nicht Gewusstes.
- **Abschluss** einmal am Tag je Fach, sobald sein Tagesplan leer ist („Für heute geschafft.“, `deckDay`): echte Werte (Abruf am Klausurtag, jetzt und vor heute), Wochenrhythmus, Ausblick auf morgen. Die Kurven der Karten von heute stehen still. Nicht Gewusstes steht als eine zugeklappte Zeile. „Fertig für heute“ gefüllt, „Extra-Runde starten“ umrandet. Nacheinander wächst der Tagesbalken (in der Farbe des Fachs) und füllt sich das Kärtchen für heute; Zahlen zählen nicht hoch. Mit „Fertig für heute“ gehen einmal am Tag die Fächer von heute in den Kasten, der Deckel schließt (`CloseBox`), ein Tipp überspringt es.

**Startseite und Aufbau**
- **Die Überschrift sagt, was heute ansteht:** „Heute 60 Karten“, „Noch 12 Karten“, „Heute geschafft.“. Auf den Reitern stehen die Karten je Fach (`byDeck`), nach einer Pause keine Zahl.
- **Woran hakt es?** (`core/why.ts`, vom Abschluss und im ⋯ des Fachs): nennt den wahrscheinlichsten Grund (Tag, einzelne Karten, Thema, ganzes Fach, Lernmenge) und die Zahl zu jedem. „Eher“, weil es eine Schätzung ist. Wie oft sie stimmt, steht in `docs/UX-PRUEFUNG.md`.
- **Auswertung** (Einstellungen, `Stats.tsx`): ein Urteil über alle Fächer, die Zahlen dazu, was von Recall benutzt wird und was schiefging (`ui/usage.ts`, nur auf dem Handy). „Bericht kopieren“ legt alles als Text in die Zwischenablage (`core/report.ts`), nie Kartentext oder Key. Neue Funktion: in `FEATURES` eintragen.
- **Höchstens ein Hinweis** auf „Heute“: Sicherung, Klausurdatum, dann immer wieder vergessene Karten (`ui/tip.ts`). Er erscheint nie, während man zusieht, und ist nach der Antwort zwei Wochen still.
- **Genau eine Hauptaktion**, immer im Bild: „Runde starten (N Karten)“ mit dem ganzen Anteil des Fachs an heute, nach dem Tagesziel „Heute geschafft.“ und „Extra-Runde starten (N Karten)“ in derselben Optik.
- **Wochenrhythmus 5 von 7**, Kalenderwoche ab Montag, statt Tages-Streak. Kommende Tage blass, kein Tag gilt als „verpasst“.
- Alle Abruf-Werte meinen denselben Tag: die Klausur oder in 30 Tagen (`deckHorizon`).
- Klausurdatum (pro Fach) und Wenn-dann-Plan werden je einmal erfragt, danach nie wieder von selbst. Ein zweiter Moment für Tage ohne den ersten („sonst nach dem Frühstück“) steht nur in den Einstellungen.
- **Daumenzone:** Häufiges unten, Touch-Targets ≥ 48 px. Seltenes oben rechts (⋯, Zahnrad auf „Heute“).

**Optik „Karteikasten“**
- Jedes Fach ist eine Registerkarte in eigener Farbe (`core/tones.ts`). Farbe sagt nur, **welches** Fach, nie wie gut; der Name steht immer dabei.
- Einzige Zeichnung sind echte Vergessenskurven (`core/curves.ts`). Keine Verzierung ohne Bedeutung.
- Linien und Zeilen (`Row`) statt umrandeter Kästen. Dunkel: keine großen hellen Flächen.
- **Schrift:** Gabarito für Überschriften, Namen und Kennzahlen, sonst Atkinson Hyperlegible Next. `headline` 40 px (eine pro Screen), `hero` 64 (nur der Abruf auf dem Abschluss), Frage 22, `value` 20, Text 16, Erklärendes 14, nichts unter 13 px.
- Text ≥ 4,5:1, Umrisse ≥ 3:1 (Test). 8-pt-Raster, Lesebreite ≤ 65ch, Übergänge 150–250 ms (einzige Ausnahme: Abschluss), `prefers-reduced-motion` respektieren.
- **Knöpfe aus Pappe** (`.key`): Hauptaktion und die beiden Antworten haben eine feste Kante (5 px, kein weicher Schatten) und gehen beim Berühren sofort hinunter, auch bei kurzem Tippen (`press.ts`). Alles andere bleibt flach.
- **Eine Funktion = eine Optik:** Hauptaktion gefüllt (eine pro Screen), Alternative umrandet, Ausweg als Text, Wert wählen = Chip, Ansicht umschalten = Segment-Schalter, Neues anlegen = gestrichelter „+“-Button, Aufklappen = Pfeil ›.
- Rot nur am Knopf „Noch nicht“, nie an Karten, Zahlen oder Texten.

**Texte**
- Freundlich, nie schuldzuweisend. Hinweise höchstens eine Zeile, Anleitungen nur beim ersten Mal, Seltenes zugeklappt.
- Kein „≈“. Fehler nennen, was zu tun ist.
- Gleiches heißt gleich: „Runde“ (nie Sprint oder Block), „Frage“, „Antwort“ (nicht Lösung, nur „Lösungsweg“), „Erklärung“ (nicht Notiz), „Klausur“, „Erstellen“ (nicht Import), „Sicherung“ (nie Backup), „Darstellung“. Im Code heißen Dinge teils noch anders (`Sprint`, `Import`).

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
- **Sicherung** des kompletten Datenbestands als JSON-Datei (Einstellungen). Beim Erstellen einmal zurücklesen, sonst gilt sie nicht als gespeichert. Alte Versionen bleiben lesbar. Hinweis auf der Startseite ab 7 Tagen, dezent, nicht rot.
- Eine Antwort gilt erst als gespeichert, wenn sie auf dem Speicher liegt (`chromeTransactionDurability: 'strict'`). Scheitert das, sagt es die Seite (`Failed`), und die Karte bleibt stehen.
- Dexie-Schema versionieren; Migrationen nie destruktiv.
- **Nextcloud** (auf Wunsch): Ist Klarheit im selben Browser verbunden, sichert sich Recall dort von selbst (`src/ui/cloudSync.ts`), nur in eine Richtung, nie im Sprint gestartet. Dann entfällt der Hinweis auf der Startseite, und oben steht ein Symbol. Das ist kein Sync: Geladen wird nur von Hand.

## 8. Stand
Alles Geplante ist gebaut (im Code: „§8“ und „Phase 3“ meinen Gemini-Key, „Methode erkennen“ und Lösungsweg). Das Seed-Deck „Kognitionspsychologie“ gibt es nur im Dev-Modus.
**Nicht jetzt:** Sync, Sprachantworten, Lerngruppen, native App.

### Pflicht-Tests (`src/core/__tests__`)
- Retrievability bei t = S ist 0,90 (±1e-6) – über ts-fsrs geprüft.
- Klausur-Priorität: In einer Simulation (z. B. 300 Karten, 14 Tage, festes Tageslimit) liegt der gewichtete mittlere R am Klausurtag **höher** als bei reiner Fälligkeits-Sortierung, und alle Gewicht-3-Karten sind ≥ 5 Tage vorher eingeführt. (Relativer Vergleich, keine festen Prozentwerte.)
- Re-Entry: nach simulierten 10 Tagen Pause stehen 5 Karten mit höchstem R vorne, danach absteigend sortiert nach gewichtetem 24-h-Verlust.
- Session mit Fehlern endet auf einer zuvor falsch beantworteten Karte.
- Extra-Runde nach erreichtem Tagesziel liefert Karten in der Reihenfolge aus 3.7 und enthält keine Karte, die heute schon mit Good/Easy bewertet wurde.
- Simulationen deterministisch (fester Seed).

## 9. Vor jedem Commit
`npm test`, `npm run build`. Kurz prüfen und im Commit nennen: Abschnitt 5 eingehalten? Etwas aus Abschnitt 6 eingebaut? Sichtbares bei 360 × 640, 412 × 892, hell, dunkel und 200 % Schrift ansehen.

## 10. Abweichungen & Freiheiten
- **Lernpsychologie vor Buchstabe:** Der Agent darf von dieser Datei abweichen, wenn es lernpsychologisch oder ergonomisch besser ist. Die Verbote aus Abschnitt 6 bleiben Verbote; Konflikte mit ihnen weiterhin melden.
- **Eintragen:** Grund kurz im Commit und in `docs/ENTSCHEIDUNGEN.md` (im Code: „§10“).
- **Geprüft und verworfen, nicht wieder vorschlagen** (Gründe dort):
  - Lernen: Stichwort-Feld vor dem Aufdecken, „Vorab raten“, „Sicher/Unsicher“ vor dem Aufdecken, Pause nach überraschenden Fehlern, eine Karte zweimal „Gewusst“ verlangen, Erklärtexte zum Lernen
  - Planung: eigene FSRS-Werte je Fach, FSRS-7, Grenze für neue Karten vor Klausuren (je Tag oder je Runde), erst Fälliges und dann Neues, fester Fachwechsel, andere Reihenfolge bei Rückstand, Streuung der Termine, Grenze nach Minuten, Runden von 5 Min. mit Halt dazwischen, das Schwerste zuerst, zweiter Block am selben Tag als Vorgabe
  - Oberfläche: tägliche Erinnerung, Hinweis auf dem Abschluss zu umformulierten Karten, Kurven ab heute oder mit Punkten an den Enden, Fachwechsel beim Prompt

## Wo steht was
- `README.md`: was die App kann, Umzug aus Anki, Befehle
- `docs/ENTSCHEIDUNGEN.md`: Entscheidungen mit Gründen, Verworfenes, Messungen. **Vor einer Änderung den Abschnitt zum Bereich lesen.**
- `docs/UX-LEITFADEN.md`: Studien zu Lernen, Motivation und Bedienung und wo sie in Recall stecken
- `docs/UX-PRUEFUNG.md`: was geprüft ist, was Menschen noch testen müssen
