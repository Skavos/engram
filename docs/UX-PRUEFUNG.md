# UX-Prüfung Recall – Dezember 2026

Prüfung nach [`UX-LEITFADEN.md`](UX-LEITFADEN.md) §7, ohne Testpersonen. Grundlage: Produktions-Build
und Dev-Build mit Seed-Deck, Chromium (Playwright) mit Handy-Viewport 412 × 915, Touch, Deutsch,
Hell und Dunkel. Was nur mit Menschen geht, steht am Ende als offene Aufgabe.

## Ergebnis in Zahlen

| Prüfung | Vorher | Nachher | Ziel |
|---|---|---|---|
| App-Start bis Karte 1 (Kaltstart, offline über Service Worker, CPU 4× gedrosselt, Median aus 5) | – | **≈ 0,8 s** (0,78–1,27 s) | < 1,5 s |
| Startseite sichtbar (gleiche Bedingungen) | – | ≈ 0,35 s | – |
| Lighthouse Performance / Barrierefreiheit / Best Practices / SEO (mobil) | – | 98–99 / 100 / 100 / 100¹ | – |
| LCP / CLS / TBT (Lighthouse, simuliertes 4G) | – | 2,1–2,3 s / 0,001 / 30–50 ms | ≤ 2,5 s / ≤ 0,1 / – |
| axe-core (WCAG 2.2 AA + Best Practice), Verstöße über alle Screens | 6 (Sprint 3, Abschluss 2, Fach 1) | 1² | 0 |
| Schrift 200 %: etwas läuft seitlich über | ja (Fachname, Navigation) | nein | nein |
| Konsolenfehler im Durchlauf | 0 | 0 | 0 |
| Unit-Tests | 90 | 97 | grün |

¹ SEO war 90 (fehlende Meta-Beschreibung), danach ergänzt.
² `target-size` in der Kartenliste eines Fachs: die Zeile, die gerade halb unter der Daumenleiste
steckt, ist nur als Streifen sichtbar. Beim Scrollen voll erreichbar; beobachten, nicht umbauen.

## Heuristische Evaluation (Nielsen) und Leitfaden-Abgleich

| # | Befund | Heuristik / Befund aus dem Leitfaden | Schwere | Änderung |
|---|---|---|---|---|
| 1 | Zur Gewohnheit fehlte der **Auslöser**: Motivation und Einfachheit sind da, aber nichts verbindet den Sprint mit dem Alltag. | Fogg B = MAP; Wenn-dann-Pläne d ≈ 0,65 | hoch | Wenn-dann-Plan: einmal nach der ersten Session gefragt, danach „In der Bahn: ein Sprint“ auf der Startseite |
| 2 | Wochenrhythmus über die **letzten 7 Tage**: eine schwache Woche hängt sieben Tage nach, die Zahl springt rückwärts, wenn ein alter Tag herausfällt. | Fresh Start; Zielgradient; Status sichtbar | mittel | Kalenderwoche Mo–So: jeden Montag frisch, die Zahl steigt nur; kommende Tage blass statt „leer“ |
| 3 | Ob FSRS **richtig kalibriert** ist, war unsichtbar. | SDT Kompetenz; Flüssigkeits-Illusion; §7-Kennzahlen | mittel | Lernbilanz unter Erweitert (Trefferquote vs. Ziel, Lerntage/Woche, Minuten, hakende Karten) |
| 4 | Rückkehr nach einer Pause wurde begrüßt, aber am Ende nicht **belohnt**. | Milkman et al. 2021 | niedrig | Abschluss: „Schön, dass du wieder da bist.“ |
| 5 | **Deaktivierte Hauptknöpfe** sahen aus wie aktive (z. B. „Key prüfen und speichern“ ohne Key). | Norman: Signifier; Nielsen #1 | mittel | Deaktiviert = 50 % Deckkraft, kein Drück-Effekt |
| 6 | **200 % Schrift**: Fachname lief aus der Karte, „Einstellungen“ schob die Seite seitlich. | Barrierefreiheit | mittel | Silbentrennung (`hyphens: auto`) für Fachnamen und Navigation |
| 7 | Sprint und Abschluss ohne **Landmarken/Überschrift** – TalkBack springt ins Leere. | WCAG 1.3.1, 2.4.6 | mittel | `main`, unsichtbare `h1`, Aktionsleiste als `footer` |

Nach der ersten Nutzung wieder entfernt: **Pause nach überraschenden Fehlern** („Noch nicht“ fällt erst,
wenn die Antwort schon gelesen ist – der Halt brachte nur einen Tipp mehr) und **Vorab raten** (das
Material kommt erst nach der Vorlesung).

Bewusst nicht umgesetzt: **tägliche Erinnerung** – ohne Server in einer PWA nicht zu einer festen Zeit
zuverlässig; Erinnerungen zur falschen Zeit sind das Dauerfeuer, das man wegwischt (siehe Leitfaden §6).

## Cognitive Walkthrough der Kernaufgaben (Tipps gezählt)

Pro Schritt geprüft: Will ich das? Sehe ich die Aktion? Passt sie zu meinem Ziel? Merke ich, dass es geklappt hat?

| Aufgabe | Tipps | Befund |
|---|---|---|
| 1. App öffnen, Sprint starten | **1** | Eine Hauptaktion; Karte 1 nach ≈ 0,8 s. Mit Lernmoment steht der Plan direkt unter der Begrüßung. |
| 2. Karte bewerten | **2** je Karte (Lösung zeigen, Gewusst/Noch nicht) | Erklärung +1; Bearbeiten/Aussetzen über ⋯ (+2). |
| 3. Importieren und 10er-Block prüfen | **3** + 1 je Karte (Import → Prompt kopieren → … → Antwort einfügen; je Karte Gewicht) | „N geprüfte Karten lernen“ danach mit 1 Tipp. Unverändert gut. |
| 4. Fach mit Klausurdatum anlegen, Prognose verstehen | **3** + Eingaben (Fächer → Neues Fach → Anlegen) | Prognose auf der Startseite („etwa N % abrufbar“) und live am Minuten-Regler. |
| 5. Nach einer Woche Pause wieder einsteigen | **1** | Keine Rückstandszahl, sichere Karten zuerst, Ende mit „Schön, dass du wieder da bist.“ |
| 6. Backup sichern / einspielen | **2** / **2** + Datei + Bestätigung | Hinweis auf der Startseite nach 7 Tagen, ein Tipp sichert. |
| Neu: Lernmoment festlegen | **1** (einmalig, auf dem Abschluss) | Danach nie wieder gefragt; änderbar in den Einstellungen. |

## Automatisch geprüft (wiederholbar)

- Unit-Tests (`npm test`): Wenn-dann-Plan, Kalenderwoche inkl. Montag als Neustart und Tagwechsel um 4:00,
  Lernbilanz (Trefferquote nur auf Wiederholungen, still unter 30; Lerntage/Woche; Minuten; hakende Karten),
  Backup behält den Lernmoment.
- Browser-Durchlauf (Playwright, hell und dunkel): Frage nach dem Lernmoment erscheint einmal und landet
  auf der Startseite; Einstellungen mit Lernbilanz; axe auf jedem Screen.

## Noch offen – braucht Menschen

1. **3 Personen, die Recall nicht kennen**, Kernaufgaben 1–4 laut denkend (Krug: nichts erklären).
   Besonders beobachten: Verstehen sie „In der Bahn: ein Sprint“?
2. Nach jeder Aufgabe **SEQ** (1 Frage, 7 Stufen), am Ende **SUS** (Ziel ≥ 80).
3. **5-Sekunden-Test** der Startseite: „Was kannst du hier machen?“
4. **TalkBack**-Sprint auf dem eigenen Handy (die Landmarken sind jetzt da, die Sprachausgabe ist ungetestet).
5. **Tagebuch** 2 Wochen; nach 4 Wochen die Lernbilanz ansehen: Trefferquote nahe 90 %? ≥ 5 Lerntage pro Woche?

## Nachprüfung 21. Dezember 2026 (nach Anki-Import, Lückentext, Bildverdeckung)

Alle Seiten mit importierten Karten, hell und dunkel, axe-core und 200 % Schrift. axe: einziger Treffer ist
der in den ersten 1,5 s absichtlich gedimmte Knopf „Lösung zeigen“. Behoben:

- Fließtext wuchs bei großer Systemschrift nicht mit (feste 16 px) → `1rem`; im Fach wird „Import“ nicht mehr abgeschnitten.
- Fächer-Liste und Fach-Seite zählten ausgesetzte Karten verschieden → „15 Karten · 1 ausgesetzt“.
- Backup-Hinweis sprach vom „letzten Backup“, auch wenn es noch keins gab.

## Nachprüfung 22. Dezember 2026: „Wann höre ich auf, ab wann ist es extra?“

Rückmeldung aus dem Alltag. Geprüft im Browser (412 × 892, 360 × 780, 360 × 640, 200 % Schrift, dunkel), dazu Tests.

| Fund | Lösung |
|---|---|
| Der Rest des Tagesziels wurde berechnet, stand aber nirgends | „Empfohlen: noch 10 Min.“ mit Balken, auf Startseite und Abschluss gleich |
| Extra-Runde sah aus wie Pflicht (gleicher gefüllter Knopf) | umrandet; darüber steht „Alles Weitere ist extra.“ und woraus die Runde besteht |
| Im Fach gab es nur „Alle durchgehen“, die empfohlene Runde nur auf der Startseite | „Empfohlene Runde (5 Min.)“ zuerst |
| Ein Vertipper beim Bewerten ließ sich nicht zurücknehmen und verschob die Karte um Wochen | Pfeil neben ⋯, auch auf dem Abschluss |
| „Fehlende Karten finden“ und „Karten verbessern“ nur im Menü eines Fachs | auch unter „Erstellen“ |
| „Kognitionspsycholog-ie“ in großer Schrift | Silbentrennung |
| Auf 360 × 640 stand der Startknopf unter der Leiste | dort weichen Woche und Kartenzahl |

Nicht geändert: „Einstellungen“ bleibt in der Leiste (gewohnter Ort, kein Problem beobachtet).

## Nachprüfung 23. Dezember 2026: Abgleich mit einer Recherche zu Lern-Apps

Grundlage: ein Leitfaden mit 15 Prüfpunkten (Lernpsychologie, Motivation, Algorithmus, UX, Testen). Geändert wurde nur,
was in der Simulation mit der echten Planungslogik oder im Browser ein messbares Problem zeigte. Die Simulationen nehmen
an, dass FSRS das Vergessen richtig beschreibt (teils mit zufällig abweichender Stabilität je Karte).

| Prüfpunkt | Stand in Recall |
|---|---|
| 1 Abruf-Format | erfüllt: freier Abruf, kein Multiple Choice |
| 2 Feedback-Tiefe | **verbessert:** Erklärung nach einem Fehler offen |
| 3 Karten selbst bearbeiten | erfüllt: Prüfen, eigener Satz, Umformulieren |
| 4 Metakognition | erfüllt über echte Zahlen; Erklärtexte dazu bewusst nicht |
| 5 Selbstbestimmung | erfüllt; Gruppen entfallen bei einem Nutzer |
| 6 Streaks und Fehler | erfüllt: 5 von 7 Tagen, keine Strafen |
| 7 Belohnung | erfüllt: Abruf am Klausurtag statt Punkte |
| 8 FSRS-6 | erfüllt, mit eigenem Nachjustieren |
| 9 Mehrere Fächer | **verbessert:** Abfolge wechselt; Rest erfüllt |
| 10 Klausur und Rückstand | **verbessert:** Heute gewusst heißt heute fertig; Rest erfüllt |
| 11 Ruhiger Lernbildschirm | erfüllt |
| 12 Wenig auf einmal | erfüllt |
| 13 Bedienung, WCAG 2.2 | **verbessert:** 200 % Schrift; Rest erfüllt |
| 14 Test mit Menschen | offen, siehe oben |
| 15 Wirksamkeit | **verbessert:** Lernbilanz vergleicht mit der Erwartung; ein echter Vergleich braucht mehr als einen Nutzer |

### Geändert

| Fund | Vorher | Nachher |
|---|---|---|
| Karten kamen in derselben Abfolge wieder (dieselbe Karte davor wie beim letzten Mal) | 17 bis 45 % | 2 bis 7 % |
| „Heute geschafft.“ kippte nach 10 Minuten zurück auf „Runde starten“ mit eben gewussten Karten | ja | nein |
| Zeit für am selben Tag wiederholte Karten, ohne Klausur, mehrere Runden am Tag | 9 %, Abruf 93,9 % | 0 %, Abruf 95,2 % |
| Lernbilanz bei wöchentlichem „Alle durchgehen“ | 97 % gegen Ziel 90 % („zu leicht“), fällige Karten aber 84 % | Vergleich mit dem Erwarteten |
| Runden, in denen bei Ablauf der Zeit eine „Noch nicht“-Karte offen blieb (ein Viertel neue Karten) | 63 % | 12 %, nur nach viermal Zeigen |
| 200 % Schrift, 360 px: Startseite 8 px zu breit, Text lief aus Knöpfen | ja | nein |

Das Mischen kostet am Klausurtag nichts (30 Tage, 400 Karten: 93,7 und 93,8 %).

### Geprüft und nicht geändert

| Vorschlag | Ergebnis |
|---|---|
| Eigene FSRS-Werte je Fach | Im srs-benchmark (gemessen mit FSRS-7) kein Gewinn: Log-Loss 0,3401 mit und ohne eigene Werte je Voreinstellung, je Stapel sogar schlechter (0,3489) |
| FSRS-7 | Log-Loss 0,3401 statt 0,3460; dafür neue Hauptversion von ts-fsrs und Umstellung aller Lernstände. Erst, wenn es ausgereift ist |
| Andere Reihenfolge bei Rückstand (noch rettbare Karten zuerst) | höchstens 0,7 Punkte Unterschied in 10 Szenarien, auch nach 90 Tagen Pause mit 1000 Karten. Ohne Klausur kommen neue Karten ohnehin erst nach den fälligen in den Plan |
| Streuung der Termine | kein Gewinn (93,7 ohne, 93,5 % mit); das Zeitbudget glättet schon |
| Höheres Ziel vor Klausuren, mehrere Erfolge nach einem Fehler | Prognose liegt schon bei 95 bis 98 %; ein zweiter Erfolg am selben Tag verliert seinen Vorteil durch spätere Wiederholungen (Rawson et al. 2018) |
| „Sicher/Unsicher“ vor dem Aufdecken | Dass sicher geglaubte Fehler besser korrigiert werden, liegt vor allem am Vorwissen (Sitzman et al. 2014). Dass die Abfrage selbst hilft, ist nicht belegt; sie kostet einen Tipp bei jeder Karte |
| Antwort eintippen, Reaktionszeit auswerten | am Handy mühsam; das Stichwort-Feld wurde deshalb schon entfernt |
| Einführung „Anstrengung ist gut“, Wochenend-Einstellung, Punkte, Ranglisten | Texte ohne Handlung; 5 von 7 Tagen deckt freie Tage ab; Verbote 6.3 |

### Browser

Chromium, 412 × 892 (hell, dunkel), 360 × 640, 360 × 780 mit 200 % Schrift, 320 × 640 mit vergrößerten Textabständen
(WCAG 1.4.12). Tippflächen überall mindestens 44 px, keine Konsolenfehler. axe-core: einziger Treffer ist wie bisher
eine Zeile, die gerade halb unter der Navigation liegt.
