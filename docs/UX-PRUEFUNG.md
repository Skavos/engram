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

Der eine Treffer von axe ist eine Zeile in einer Kartenliste, die gerade halb unter der Navigation steckt. Beim Scrollen ist sie voll erreichbar: beobachten, nicht umbauen. Der in den ersten 1,5 s gedimmte Knopf „Antwort zeigen“ ist Absicht, sein Text bleibt lesbar (mindestens 4,5:1, Test).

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

### Kann ich mich auf den Lernplan verlassen? (25. Dezember 2026)

**Rechnet FSRS richtig?** Verglichen mit `py-fsrs` 6.3.4, der Referenz der FSRS-Entwickler, in 4000 zufälligen Verläufen mit 38 269 Antworten: gleiche Werte für Schwierigkeit und Lernphase, die Stabilität weicht nur an ihrer Obergrenze (100 Jahre) ab, in 56 Fällen. Fällig wird eine Karte in 5053 Fällen ein bis zwei Tage später, weil `ts-fsrs` wie Anki „Gewusst“ mindestens einen Tag länger macht als „Mühsam gewusst“.

**Kommt jede Karte, wie sie soll?** Vier Lagen mit je 30 Durchläufen, der ganze Weg durch Plan, Runde und Datenbank, 40 % der Runden vorzeitig beendet, jeder vierte bis fünfte Tag ausgelassen. In keinem Durchlauf kam im Tagesplan eine Karte zu früh oder noch einmal, die heute schon gewusst war, und jeder Lernstand passte genau zu seinem Verlauf. Kleiner und dauerhaft läuft das in `src/ui/__tests__/plan.test.ts`.

| Lage | Abruf am Ende | Normal, Wichtig, Sehr wichtig | Offene „Noch nicht“, die später als am nächsten Tag kamen: vorher, jetzt |
|---|---|---|---|
| Ohne Klausur, 60 Tage | 94 % | 95, 94, 94 % | 1 %, 1 % |
| Klausur in 40 Tagen | 98 % | 98, 98, 98 % | 50 %, 16 % |
| Klausur in 40 Tagen, 12 Tage Ferien | 98 % | 98, 98, 98 % | 61 %, 17 % |
| Knapp: 300 Karten, 30 Tage, 10 Min. am Tag | 95 % | 92, 95, 97 % | 82 %, 13 % |

Der Abruf selbst ändert sich durch die neue Regel nicht messbar (−0,4 bis +0,4 Punkte, Unsicherheit bis 0,9). Wichtigkeit wirkt, wenn die Zeit knapp ist; sonst sitzt ohnehin alles. Bei knapper Zeit waren alle sehr wichtigen Karten nach vier Tagen eingeführt, die normalen nach 15. Fällige Karten kamen höchstens 6 Tage zu spät, bei knapper Zeit 10, über die Ferien 19: Mit Klausur entscheidet der Nutzen für den Klausurtag, nicht das Datum. Der Rest kommt später, weil Tage ausfielen oder die nächste Runde einem anderen Fach gehörte.

**Welche Reihenfolge vor Klausuren?** Drei Regeln im Vergleich, je 30 Durchläufe, in drei Lagen kommen die Karten in wöchentlichen Schüben über „Prüfen“ dazu:

| Lage | Nach Nutzen für den Klausurtag (so ist es) | Höchstens die Hälfte neu | Erst Fälliges, dann Neues |
|---|---|---|---|
| Semester, 2 Fächer, je 20 Karten pro Woche | 97,0 %, schwere Runden 12 % | 0,0 ± 0,1 Punkte, 12 % | −0,1 ± 0,3 Punkte, 12 % |
| Viel Stoff: 50 Karten pro Woche, 10 Min. am Tag | 95,1 %, 16 % | +0,4 ± 0,6 Punkte, 14 % | −0,2 ± 0,8 Punkte, 13 % |
| Alle 300 Karten am ersten Tag, 10 Min. am Tag | 94,7 %, 27 % | +0,6 ± 0,7 Punkte, 17 % | −1,7 ± 1,2 Punkte, 16 % |
| Viel Stoff, in der letzten Woche nicht gelernt | 89,4 %, 17 % | −0,3 ± 0,4 Punkte, 14 % | −0,8 ± 0,8 Punkte, 15 % |

„Schwer“ ist eine Runde, in der mehr als ein Drittel der Antworten „Noch nicht“ war. Es bleibt bei der Reihenfolge nach Nutzen: Keine andere bringt messbar mehr Abruf, und nur bei „Erst Fälliges“ kamen einzelne Karten bis zur Klausur nie dran (bis zu 1 %). Die Hälfte-Regel wirkt nur deutlich, wenn alles am ersten Tag da ist. Auch dort bleibt der Anteil „Noch nicht“ im Schnitt gleich (23 %), und frisch geprüfte Karten warten länger: Bei viel Stoff kamen 69 statt 77 % noch am selben Tag dran.

**Firefox:** Der fertige Bau lief am 25. Dezember 2026 auch in Firefox 136 (Rechner, ohne Bildschirm, mit nachgestellten Berührungen): Knopf sofort unten, früher Tipp, Schutz vor dem Doppeltipp, Kartenwechsel ohne ausgelassenes Bild, „Weiter“, alle Seiten hell und dunkel ohne Überlauf. Firefox für Android selbst wurde nicht geprüft.

Grenze: Die Simulation nimmt an, dass FSRS das Vergessen richtig beschreibt. Ob das für die eigenen Karten stimmt, zeigt nur die Lernbilanz unter Einstellungen, Erweitert.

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
