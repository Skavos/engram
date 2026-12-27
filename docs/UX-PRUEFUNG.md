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

Der eine Treffer von axe ist eine Zeile in einer Kartenliste, die gerade halb unter der Navigation steckt. Beim Scrollen ist sie voll erreichbar: beobachten, nicht umbauen. Der in den ersten 0,7 s gedimmte Knopf „Antwort zeigen“ ist Absicht, sein Text bleibt lesbar (mindestens 4,5:1, Test).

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
| Runden, in denen eine „Noch nicht“-Karte offen blieb (ein Viertel neue Karten) | 63 % | 0 %, seit eine Karte ohne Grenze wiederkommt (davor 12 %) |
| Zwei Fächer mit gleichem Klausurtag, knappe Zeit | 97 und 79 % | beide 94 % |

Das Mischen kostet am Klausurtag nichts (30 Tage, 400 Karten: 93,7 und 93,8 %).

### Kann ich mich auf den Lernplan verlassen? (25. Dezember 2026)

**Rechnet FSRS richtig?** Verglichen mit `py-fsrs` 6.3.4, der Referenz der FSRS-Entwickler, in 4000 zufälligen Verläufen mit 38 269 Antworten: gleiche Werte für Schwierigkeit und Lernphase, die Stabilität weicht nur an ihrer Obergrenze (100 Jahre) ab, in 56 Fällen. Fällig wird eine Karte in 5053 Fällen ein bis zwei Tage später, weil `ts-fsrs` wie Anki „Gewusst“ mindestens einen Tag länger macht als „Mühsam gewusst“.

**Kommt jede Karte, wie sie soll?** Sechs Lagen mit je 30 Durchläufen, der ganze Weg durch Plan, Runde und Datenbank, 40 % der Runden vorzeitig beendet (davon gut die Hälfte mit „Weiter“ fortgesetzt), jeder vierte bis fünfte Tag ausgelassen. In keinem Durchlauf kam im Tagesplan eine Karte zu früh oder noch einmal, die heute schon gewusst war, und jeder Lernstand passte genau zu seinem Verlauf. Kleiner und dauerhaft läuft das in `src/ui/__tests__/plan.test.ts`.

„Vorher“ ist die Fassung ohne „Lernphase zuerst“ (3.3 in `AGENTS.md`), „jetzt“ die mit:

| Lage | Abruf am Ende: vorher, jetzt | Neue Karte kommt wieder nach: vorher, jetzt | Offene „Noch nicht“, die später als am nächsten Tag kamen: vorher, jetzt |
|---|---|---|---|
| Semester, 2 Fächer, je 20 Karten pro Woche | 97,0, 96,7 % (−0,3 ± 0,5) | 1,4, 1,3 Tagen | 3, 4 % |
| Viel Stoff: 50 Karten pro Woche, 10 Min. am Tag | 94,5, 94,2 % (−0,3 ± 0,8) | 1,6, 1,4 Tagen | 11, 9 % |
| Alle 300 Karten am ersten Tag, 10 Min. am Tag | 91,4, 93,3 % (+2,0 ± 1,4) | 9,4, 1,6 Tagen | 11, 8 % |
| Viel Stoff, in der letzten Woche nicht gelernt | 88,2, 88,2 % (+0,1 ± 0,7) | 1,8, 1,5 Tagen | 4, 7 % |
| Klausur in 40 Tagen, 12 Tage Ferien | 97,9, 98,0 % (+0,1 ± 0,6) | 4,4, 2,6 Tagen | 18, 11 % |
| Ohne Klausur, 60 Tage | 94,5, 94,5 % (−0,1 ± 0,2) | 1,3, 1,2 Tagen | 2, 1 % |

Mehr Abruf ist nur in der dritten Lage messbar. Dort sinkt auch der Anteil schwerer Runden (mehr als ein Drittel „Noch nicht“) von 37 auf 24 %. Der Preis: Die letzten normalen Karten kommen dort erst an Tag 27 statt 14 zum ersten Mal dran, die sehr wichtigen weiter bis Tag 5. In der vierten Lage blieb eine normale Karte von 9000 bis zur Klausur ungesehen.

**Zweimal „Gewusst“ oder eine andere Reihenfolge?** Gegen die Fassung „vorher“, gleiche Lernzeit, je 30 Durchläufe, Unterschied im Abruf in Punkten:

| Lage | Neue Karten zweimal je Runde | Höchstens die Hälfte neu | Erst Fälliges, dann Neues |
|---|---|---|---|
| Semester | −0,1 ± 0,5 | 0,0 ± 0,1 | 0,0 ± 0,3 |
| Viel Stoff | −0,6 ± 0,9 | +0,1 ± 0,6 | 0,0 ± 1,0 |
| Alles am ersten Tag | −1,6 ± 1,4 | +0,8 ± 1,5 | −0,8 ± 2,0, 2,5 % der Karten nie gesehen |
| Letzte Woche nicht gelernt | −1,6 ± 0,7 | −0,1 ± 0,8 | −1,4 ± 1,4, 2,4 % der Karten nie gesehen |

Die erste Fassung dieser Tabellen nahm an, dass eine einmal gewusste Karte auch Tage später noch zu 85 % sitzt. Das war falsch und verdeckte, wie lange neue Karten warteten. Jetzt gilt das nur am selben Tag, danach rechnet auch hier FSRS.

**Firefox:** Der fertige Bau lief am 25. Dezember 2026 auch in Firefox 136 (Rechner, ohne Bildschirm, mit nachgestellten Berührungen): Knopf sofort unten, früher Tipp, Schutz vor dem Doppeltipp, Kartenwechsel ohne ausgelassenes Bild, „Weiter“, alle Seiten hell und dunkel ohne Überlauf. Firefox für Android selbst wurde nicht geprüft.

**Bewegungen vom 26. Dezember 2026** (Tag füllt sich, Kasten schließt, Karten beim Prüfen): ganzer Lerntag im Browser durchgespielt, in Chromium und Firefox 136 dieselben Bilder ohne Fehler, hell, dunkel, 360 × 640 und 200 % Schrift. Fertiger Bau mit vierfach gebremstem Prozessor: kein Bild über 34 ms. Der Kasten braucht vom Tippen bis zur Startseite 1,5 s, kommt am selben Tag kein zweites Mal und entfällt bei `prefers-reduced-motion`. Ein Doppeltipp beim Prüfen entscheidet nur eine Karte. Das echte Handy fehlt.

Grenze: Die Simulation nimmt an, dass FSRS das Vergessen richtig beschreibt. FSRS rechnet für ein zweites „Gewusst“ nach zehn Minuten fast keinen Gewinn. Dass zweimal nicht besser ist, zeigt die Simulation also nur unter dieser Annahme; dafür sprechen die Studien in `docs/UX-LEITFADEN.md`. Ob das für die eigenen Karten stimmt, zeigt nur die Lernbilanz unter Einstellungen, Erweitert.

### Woran hakt es, und wie viel Zeit ist nötig? (27. Dezember 2026)

**Grund erkennen** (`core/why.ts`): simulierte Lernende mit der echten Planung, 28 Tage, 190 Karten je Fach, 30 Durchläufe je Lage. Der wahre Grund war bekannt, gezählt ist, was die Seite nennt.

| Wahre Lage | Genannt |
|---|---|
| Vergisst wie erwartet | „Alles wie erwartet“ 100 % |
| Ein schlechter Tag | der Tag 100 %, schon nach 14 Tagen 76 % |
| 3 bis 6 % der Karten schwer | die Karten 63 bis 67 %, sonst meist nichts |
| 12 % der Karten schwer | die Karten 48 %, sonst meist das ganze Fach; genannte Karten zu etwa 70 % die richtigen |
| Ganzes Fach schwerer | das Fach 77 bis 79 % |
| Ein Thema deutlich schwerer | das Thema 87 %; bei kleinem Unterschied nur 40 % |
| Viele Tage ausgelassen | die Lernzeit 84 % |

Ein Thema wurde ohne Grund in höchstens 11 % der Fälle genannt. Erst ab 4 Karten gilt etwas als Thema. Zu wenig Karten am Tag erkennt die Seite nicht am Vergessen, sondern nur an der Prognose.

**Empfohlene Lernmenge** (`core/advice.ts`), gerechnet, als die Grenze noch in Minuten stand: zwei Fächer, 14 Tage mit 15 Min., dann bis zur Klausur mit 10 bis 60 Min. weitergelernt, 6 Durchläufe, 22 s je Antwort, noch mit 3 Punkten Spielraum. „Nötig“ ist die kürzeste Zeit, die wirklich höchstens 3 Punkte unter der besten blieb.

| Lage | Vorhersage empfiehlt | Nötig |
|---|---|---|
| 380 Karten, 4 Wochen | 25 bis 30 | 30 |
| Dasselbe, vergisst doppelt so schnell | 25 bis 30 | 40 |
| Dasselbe, viermal so schnell | 30 | 50 |
| 140 Karten | 10 bis 15 | 10 |
| 600 Karten | 40 bis 50 | 50 |
| 380 Karten, 10 Tage | 50 | 60 |

Wer schneller vergisst als erwartet, bekommt also eher zu wenig empfohlen. Deshalb sagt „Woran hakt es?“ in diesem Fall nie, die Zeit reiche, und deshalb rechnet die Empfehlung inzwischen mit 1 statt 3 Punkten Spielraum. Das ist mit FSRS simuliert und nicht an echtem Vergessen geprüft.

**Genauso viel wie in Anki?** (mit der Grenze in Minuten, vor `maxCards`): zwei Fächer, 20 s je Antwort, jeder siebte Tag fällt aus, 4 Durchläufe. „Anki“ heißt: alles Fällige und 20 neue Karten je Fach und Tag, ohne Grenze. Gewusst am Klausurtag in Prozent, dahinter Minuten je Lerntag im Schnitt und am längsten Tag:

| | Anki | Recall bis 20 Min. | bis 30 | bis 45 | bis 60 |
|---|---|---|---|---|---|
| 300 Karten, 6 Wochen | 95, 25, 75 | 96, 19 | 96, 21 | **98, 23, 47** | 98, 22, 61 |
| Dasselbe, vergisst doppelt so schnell | 91, 28, 67 | 89 | 92, 25 | **95, 27, 46** | 95, 27 |
| 300 Karten, 3 Wochen | 96, 40, 77 | 86 | 96, 30 | **97, 34, 47** | 96, 36 |
| 600 Karten, 6 Wochen | 95, 47, 113 | 82 | 93, 30 | **96, 39, 47** | 96, 44 |

Mit 45 Min. ist es also dieselbe Arbeit wie in Anki oder etwas weniger, ohne die sehr langen Tage, und am Klausurtag sitzt 1 bis 4 Punkte mehr. Unterschiede unter 2 Punkten können Zufall sein. Die Rechnung nimmt für beide dasselbe Vergessen nach FSRS an; ein Vergleich mit echten Menschen ist das nicht.

**Wie viele Karten am Tag?** (`maxCards`, 27. Dezember 2026): mit der echten Planung der App, zwei Fächer, Klausur in 6 Wochen, 20 s je Antwort, jeder siebte Tag fällt aus. Gewusst am Klausurtag in Prozent:

| Höchstens am Tag | 60 | 100 | 150 | 200 | 300 |
|---|---|---|---|---|---|
| 300 Karten | 95,7 | 97,2 | 97,8 | **98,0** | 97,9 |
| 600 Karten | 90,5 | 95,6 | 96,5 | **97,8** | 98,1 |
| 600 Karten, vergisst schneller | 85,4 | 92,9 | 94,4 | **94,7** | 95,6 |
| 600 Karten, 8 Tage Pause dazwischen | 87,3 | 95,3 | 96,2 | **96,4** | 97,3 |
| 600 Karten, alle am ersten Tag da | | | 96,3 | **97,8** | 98,0 |

Minuten je Lerntag im Schnitt und am längsten Tag, bei 20 s je Antwort:

| Höchstens am Tag | 150 | 200 | 300 |
|---|---|---|---|
| 300 Karten | 23, 76 | **23, 83** | 23, 112 |
| 600 Karten | 42, 80 | **44, 99** | 46, 148 |
| 600 Karten, alle am ersten Tag da | 44, 87 | **44, 115** | 48, 173 |

Eine höhere Grenze kostet im Schnitt fast keine Zeit, weil der Tag mit der letzten fälligen Karte endet; nur die längsten Tage werden länger. Mit 200 greift sie bei 300 Karten an 2 % der Tage, bei 600 an 12 %. Eine Karte braucht im Schnitt etwa 1,3 Antworten. Je 4 Durchläufe, Unterschiede unter 2 Punkten können Zufall sein.

Mehr Lerntage oder längere Tage? Bei 600 Karten (noch mit höchstens viermal je Runde): 3 Lerntage pro Woche mit höchstens 150 Karten 94,2 %, 3 Tage mit 300 Karten 96,9 %, 5 Tage mit 150 Karten 96,7 %. Beides hilft also gleich viel. Die Auswertung sagt deshalb nur, dass die Tage mit mehr Lerntagen kürzer werden.

**In einem Zug statt alle 5 Min. eine Pause** (`goalOn`): simuliert mit zwei Fächern über 42 Tage, je 16 Durchläufe, Unterschied im Abruf am Klausurtag in Punkten: −0,3 ± 0,3, +0,1 ± 0,5, −0,2 ± 0,6, +0,6 ± 0,6, +0,3 ± 0,7, +1,2 ± 1,0. Es kostet also nichts und bringt für sich genommen auch nichts; es ist nur einfacher.

**Ganzer Lerntag im Browser** (27. Dezember 2026, beschleunigte Uhr, erfundene Karten): Chromium bei 412 × 892 hell, 360 × 640 dunkel und 200 % Schrift, Firefox 162 am Rechner (500 px breit, schmaler geht es dort nicht). Jedes Fach lief in einem Zug bis „Für heute geschafft.“, dazu abbrechen und weitermachen, neunmal zurücknehmen über eine neue Planung hinweg, Karte in der Runde bearbeiten, Extra-Runde, Kasten schließen. Nach der Umstellung auf „höchstens 45 Min.“ alle 14 Seiten und ganze Lerntage noch einmal in Chromium, auch mit den Einstellungen einer alten Fassung. Keine Fehler, nichts läuft seitlich über, die Linie geht nur beim Zurücknehmen zurück. Der Kartenwechsel dauert in Firefox 0,28 s, die nächste Frage liegt nach 35 ms da. **Nicht geprüft:** das echte Handy und Firefox für Android. Nach der Grenze von 45 Min. und dem kürzeren Abschluss am selben Tag noch einmal in beiden Browsern: ohne Fehler. Mit der Grenze nach Karten noch einmal in Chromium, hell, dunkel und mit 200 % Schrift: ganze Lerntage, alle 15 Seiten, Einstellungen einer alten Fassung. Lagen einzelne Karten fünf Minuten offen und wurde die Runde zwischendurch beendet, kamen trotzdem alle 20 angekündigten Karten, gezählt wurden 11 statt 36 Min. In Firefox zwei ganze Lerntage und die Auswertung, ohne Fehler.

### Welche Reihenfolge, und wie ehrlich muss man bewerten? (27. Dezember 2026)

Gewusster Anteil am Klausurtag in Prozent, simuliert: zwei Fächer, 6 Wochen, 20 Min. am Tag (letzte Zeile 15), jeder fünfte Tag fällt aus, 6 Durchläufe. Unterschiede unter 2 Punkten sind Zufall.

| | Recall | nur Nutzen | nach Fälligkeit | Unsicherstes zuerst | Schwerstes zuerst |
|---|---|---|---|---|---|
| 380 Karten | 92 | 89 | 80 | 77 | 77 |
| Vergisst doppelt so schnell | 81 | 81 | 63 | 62 | 59 |
| 12 % sehr schwere Karten | 90 | 88 | 79 | 75 | 71 |
| 600 Karten, 15 Min. | 62 | 69 | 39 | 41 | 40 |

Die drei rechten Spalten nehmen Neues erst, wenn nichts mehr fällig ist. Die letzte Zeile deckte einen Fehler auf: Bei zu vielen neuen Karten für zu wenig Zeit kamen 100 bis 160 davon nie dran. Seitdem gehen sie dann vor (`crowded`):

| | vorher | jetzt |
|---|---|---|
| 500 neue Karten, Klausur in 12 Tagen, 30 Min. | 57, davon 159 nie gesehen | 63, 97 nie gesehen |
| 600 Karten, 6 Wochen, 15 Min. | 63, 102 nie gesehen | 69, 36 nie gesehen |
| 380 bis 900 Karten, 6 Wochen, 30 Min. | 78 bis 96 | gleich |

**Zu mild oder zu streng bewertet** (380 Karten): Wer jede vierte vergessene Karte als „Gewusst“ durchwinkt, landet bei 92 statt 92, bei jeder zweiten bei 91. Wer jede zehnte gewusste Karte auf „Noch nicht“ setzt, verliert 4 Punkte, weil die Zeit an anderer Stelle fehlt. Einzelne Fehlgriffe schaden dem Plan also kaum. Die Rechnung kennt aber nicht, dass man beim ehrlichen Prüfen genauer hinsieht.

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
| Wirksamkeit | Auswertung vergleicht mit der Erwartung; ein echter Vergleich braucht mehr als einen Nutzer |

## Noch offen, braucht Menschen

1. **3 Personen, die Recall nicht kennen**, Kernaufgaben 1 bis 4 aus dem Leitfaden, laut denkend. Nichts erklären.
2. Nach jeder Aufgabe **SEQ** (1 Frage, 7 Stufen), am Ende **SUS** (Ziel ≥ 80).
3. **5-Sekunden-Test** der Startseite: „Was kannst du hier machen?“
4. **TalkBack** auf dem eigenen Handy: eine ganze Runde lernen.
5. **Tagebuch** über 2 Wochen; nach 4 Wochen die Auswertung ansehen: Trefferquote nahe der Erwartung? Mindestens 5 Lerntage pro Woche?
