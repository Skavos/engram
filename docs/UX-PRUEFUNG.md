# UX-Prüfung Recall, Dezember 2026

Was geprüft ist, wie und mit welchem Ergebnis. Grundlage ist [`UX-LEITFADEN.md`](UX-LEITFADEN.md), Abschnitt 7. Alles ohne Testpersonen, am Rechner mit Chromium (Playwright) im Handyformat. Was daraus geändert oder verworfen wurde, steht in [`ENTSCHEIDUNGEN.md`](ENTSCHEIDUNGEN.md).

## Ergebnis in Zahlen

| Prüfung | Ergebnis | Ziel |
|---|---|---|
| App-Start bis Karte 1 (Kaltstart, offline, CPU 4× gedrosselt, Median aus 5) | etwa 0,8 s (0,78 bis 1,27 s) | < 1,5 s |
| Startseite sichtbar (gleiche Bedingungen) | etwa 0,35 s | |
| Lighthouse Performance, Barrierefreiheit, Best Practices, SEO (mobil) | 98 bis 99, 100, 100, 100 | |
| LCP, CLS, TBT (Lighthouse, simuliertes 4G) | 2,1 bis 2,3 s, 0,001, 30 bis 50 ms | ≤ 2,5 s, ≤ 0,1 |
| axe-core (WCAG 2.2 AA und Best Practice), alle Seiten, hell und dunkel | 1 Treffer (siehe unten) | 0 |
| Schrift 200 %, auch bei 360 px Breite | nichts läuft seitlich über | |
| Vergrößerte Textabstände bei 320 × 640 (WCAG 1.4.12) | bestanden | |
| Tippflächen | überall mindestens 44 px | 48 px |

Der eine Treffer von axe ist eine Zeile in einer Kartenliste, die gerade halb unter der Navigation steckt. Beim Scrollen ist sie voll erreichbar: beobachten, nicht umbauen. Der in den ersten 1,5 s gedimmte Knopf „Antwort zeigen“ ist Absicht.

Gemessen bis zum 23. Dezember 2026. Die Zahlen zum Tempo stammen von vor der Nextcloud-Sicherung.

## Tipps je Kernaufgabe

Pro Schritt geprüft: Will ich das? Sehe ich die Aktion? Passt sie zu meinem Ziel? Merke ich, dass es geklappt hat?

| Aufgabe | Tipps |
|---|---|
| App öffnen, Runde starten | 1 |
| Karte bewerten | 2 je Karte, Erklärung 1 mehr, Bearbeiten oder Aussetzen 2 mehr |
| Karten aus einem Skript erstellen und 10 prüfen | 3 und 1 je Karte, danach „N geprüfte Karten lernen“ mit 1 |
| Fach mit Klausurdatum anlegen | 3 und die Eingaben |
| Nach einer Woche Pause wieder einsteigen | 1 |
| Sicherung speichern, laden | 2, beim Laden dazu Datei und Bestätigung |

## Planung, simuliert mit der echten Logik

Die Simulationen nehmen an, dass FSRS das Vergessen richtig beschreibt, teils mit zufällig abweichender Stabilität je Karte.

| Frage | Vorher | Nachher |
|---|---|---|
| Karten mit derselben Karte davor wie beim letzten Mal | 17 bis 45 % | 2 bis 7 % |
| Zeit für am selben Tag wiederholte Karten, ohne Klausur | 9 %, Abruf 93,9 % | 0 %, Abruf 95,2 % |
| Runden, in denen eine „Noch nicht“-Karte offen blieb (ein Viertel neue Karten) | 63 % | 12 %, nur nach viermal Zeigen |
| Zwei Fächer mit gleichem Klausurtag, knappe Zeit | 97 und 79 % | beide 94 % |

Das Mischen kostet am Klausurtag nichts (30 Tage, 400 Karten: 93,7 und 93,8 %).

## Abgleich mit 15 Prüfpunkten aus einer Recherche zu Lern-Apps

| Prüfpunkt | Stand |
|---|---|
| Abruf-Format | erfüllt: freier Abruf, kein Multiple Choice |
| Feedback-Tiefe | erfüllt: Erklärung nach einem Fehler offen |
| Karten selbst bearbeiten | erfüllt: Prüfen, eigener Satz, Umformulieren |
| Metakognition | erfüllt über echte Zahlen; Erklärtexte bewusst nicht |
| Selbstbestimmung | erfüllt; Gruppen entfallen bei einem Nutzer |
| Serien und Fehler | erfüllt: 5 von 7 Tagen, keine Strafen |
| Belohnung | erfüllt: Abruf am Klausurtag statt Punkte |
| FSRS-6 | erfüllt, mit eigenem Nachjustieren |
| Mehrere Fächer | erfüllt: Zeit nach Nutzen verteilt, Abfolge wechselt |
| Klausur und Rückstand | erfüllt |
| Ruhiger Lernbildschirm | erfüllt |
| Wenig auf einmal | erfüllt |
| Bedienung, WCAG 2.2 | erfüllt, TalkBack ungeprüft |
| Test mit Menschen | **offen** |
| Wirksamkeit | Lernbilanz vergleicht mit der Erwartung; ein echter Vergleich braucht mehr als einen Nutzer |

## Noch offen, braucht Menschen

1. **3 Personen, die Recall nicht kennen**, Kernaufgaben 1 bis 4 aus dem Leitfaden, laut denkend. Nichts erklären.
2. Nach jeder Aufgabe **SEQ** (1 Frage, 7 Stufen), am Ende **SUS** (Ziel ≥ 80).
3. **5-Sekunden-Test** der Startseite: „Was kannst du hier machen?“
4. **TalkBack** auf dem eigenen Handy: eine ganze Runde lernen.
5. **Tagebuch** über 2 Wochen; nach 4 Wochen die Lernbilanz ansehen: Trefferquote nahe der Erwartung? Mindestens 5 Lerntage pro Woche?
