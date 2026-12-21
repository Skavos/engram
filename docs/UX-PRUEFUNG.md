# UX-Prüfung Engram – Dezember 2026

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
| Unit-Tests | 90 | 100 | grün |

¹ SEO war 90 (fehlende Meta-Beschreibung), danach ergänzt.
² `target-size` in der Kartenliste eines Fachs: die Zeile, die gerade halb unter der Daumenleiste
steckt, ist nur als Streifen sichtbar. Beim Scrollen voll erreichbar; beobachten, nicht umbauen.

## Heuristische Evaluation (Nielsen) und Leitfaden-Abgleich

| # | Befund | Heuristik / Befund aus dem Leitfaden | Schwere | Änderung |
|---|---|---|---|---|
| 1 | Zur Gewohnheit fehlte der **Auslöser**: Motivation und Einfachheit sind da, aber nichts verbindet den Sprint mit dem Alltag. | Fogg B = MAP; Wenn-dann-Pläne d ≈ 0,65 | hoch | Wenn-dann-Plan: einmal nach der ersten Session gefragt, danach „In der Bahn → ein Sprint“ auf der Startseite |
| 2 | Wochenrhythmus über die **letzten 7 Tage**: eine schwache Woche hängt sieben Tage nach, die Zahl springt rückwärts, wenn ein alter Tag herausfällt. | Fresh Start; Zielgradient; Status sichtbar | mittel | Kalenderwoche Mo–So: jeden Montag frisch, die Zahl steigt nur; kommende Tage blass statt „leer“ |
| 3 | Ob FSRS **richtig kalibriert** ist, war unsichtbar. | SDT Kompetenz; Flüssigkeits-Illusion; §7-Kennzahlen | mittel | Lernbilanz unter Erweitert (Trefferquote vs. Ziel, Lerntage/Woche, Minuten, hakende Karten) |
| 4 | **Überraschende Fehler** gingen im Tempo unter – der Daumen liegt schon auf dem nächsten Knopf. | Hyperkorrektur; Feedback nach dem Test | mittel | Bei „Noch nicht“ auf einer sicheren Karte (R ≥ 0,85): kurz anhalten, Erklärung offen, „Weiter“ |
| 5 | Vor einer Vorlesung gab es keinen Weg, neue Karten **vorab** zu sehen, ohne sie zu lernen. | Pretesting | niedrig | Fach → ⋯ → „Neue Karten vorab raten“, ohne Bewertung |
| 6 | Rückkehr nach einer Pause wurde begrüßt, aber am Ende nicht **belohnt**. | Milkman et al. 2021 | niedrig | Abschluss: „Schön, dass du wieder da bist.“ |
| 7 | **Deaktivierte Hauptknöpfe** sahen aus wie aktive (z. B. „Key prüfen und speichern“ ohne Key). | Norman: Signifier; Nielsen #1 | mittel | Deaktiviert = 50 % Deckkraft, kein Drück-Effekt |
| 8 | **200 % Schrift**: Fachname lief aus der Karte, „Einstellungen“ schob die Seite seitlich. | Barrierefreiheit | mittel | Silbentrennung (`hyphens: auto`) für Fachnamen und Navigation |
| 9 | Sprint, Abschluss und Vorab-Raten ohne **Landmarken/Überschrift** – TalkBack springt ins Leere. | WCAG 1.3.1, 2.4.6 | mittel | `main`, unsichtbare `h1`, Aktionsleiste als `footer` |
| 10 | Vorab raten liegt im ⋯-Menü – selten gebraucht (Daumenzone-Regel), aber schlechter auffindbar. | Wiedererkennen statt Erinnern | offen | Im Usability-Test (Aufgabe unten) prüfen; Fach zeigt „· N neu“ als Hinweis |

Bewusst nicht umgesetzt: **tägliche Erinnerung** – ohne Server in einer PWA nicht zu einer festen Zeit
zuverlässig; Erinnerungen zur falschen Zeit sind das Dauerfeuer, das man wegwischt (siehe Leitfaden §6).

## Cognitive Walkthrough der Kernaufgaben (Tipps gezählt)

Pro Schritt geprüft: Will ich das? Sehe ich die Aktion? Passt sie zu meinem Ziel? Merke ich, dass es geklappt hat?

| Aufgabe | Tipps | Befund |
|---|---|---|
| 1. App öffnen, Sprint starten | **1** | Eine Hauptaktion; Karte 1 nach ≈ 0,8 s. Mit Lernmoment steht der Plan direkt unter der Begrüßung. |
| 2. Karte bewerten | **2** je Karte (Lösung zeigen, Gewusst/Noch nicht) | +1 nur bei überraschendem Fehler; Erklärung +1; Bearbeiten/Aussetzen über ⋯ (+2). |
| 3. Importieren und 10er-Block prüfen | **3** + 1 je Karte (Import → Prompt kopieren → … → Antwort einfügen; je Karte Gewicht) | „Jetzt lernen“ danach mit 1 Tipp. Unverändert gut. |
| 4. Fach mit Klausurdatum anlegen, Prognose verstehen | **3** + Eingaben (Fächer → Neues Fach → Anlegen) | Prognose auf der Startseite („Dann abrufbar ≈ N %“) und live am Minuten-Regler. |
| 5. Nach einer Woche Pause wieder einsteigen | **1** | Keine Rückstandszahl, sichere Karten zuerst, Ende mit „Schön, dass du wieder da bist.“ |
| 6. Backup sichern / einspielen | **2** / **2** + Datei + Bestätigung | Hinweis auf der Startseite nach 14 Tagen, ein Tipp sichert. |
| Neu: Lernmoment festlegen | **1** (einmalig, auf dem Abschluss) | Danach nie wieder gefragt; änderbar in den Einstellungen. |
| Neu: Vorab raten | **3** (⋯ → Vorab raten → Los) + 2 je Karte | Erstes ungelerntes Thema ist vorausgewählt (Default statt Entscheidung). |

## Automatisch geprüft (wiederholbar)

- Unit-Tests (`npm test`): Wenn-dann-Plan, Kalenderwoche inkl. Montag als Neustart und Tagwechsel um 4:00,
  Hyperkorrektur-Schwelle, Vorab-Raten (nur neue, nicht ausgesetzte Karten; max. 10; nach Thema),
  Lernbilanz (Trefferquote nur auf Wiederholungen, still unter 30; Lerntage/Woche; Minuten; hakende Karten),
  Backup behält den Lernmoment.
- Browser-Durchlauf (Playwright, hell und dunkel): überraschender Fehler hält an und öffnet die Erklärung;
  Frage nach dem Lernmoment erscheint einmal und landet auf der Startseite; Vorab raten legt **keine**
  Bewertungen an (Zahl der ReviewLogs unverändert); Einstellungen mit Lernbilanz; axe auf jedem Screen.

## Noch offen – braucht Menschen

1. **3 Personen, die Engram nicht kennen**, Kernaufgaben 1–4 laut denkend (Krug: nichts erklären).
   Besonders beobachten: Finden sie „Vorab raten“? Verstehen sie „In der Bahn → ein Sprint“?
2. Nach jeder Aufgabe **SEQ** (1 Frage, 7 Stufen), am Ende **SUS** (Ziel ≥ 80).
3. **5-Sekunden-Test** der Startseite: „Was kannst du hier machen?“
4. **TalkBack**-Sprint auf dem eigenen Handy (die Landmarken sind jetzt da, die Sprachausgabe ist ungetestet).
5. **Tagebuch** 2 Wochen; nach 4 Wochen die Lernbilanz ansehen: Trefferquote nahe 90 %? ≥ 5 Lerntage pro Woche?
