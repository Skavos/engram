# UX- und Lern-Leitfaden für Recall

Hintergrund für Design-Entscheidungen, kein Regelwerk: Verbindlich ist [`CLAUDE.md`](../CLAUDE.md).
Studien sind aus dem Gedächtnis zusammengefasst; Autoren und Kernaussagen stimmen, Prozentzahlen
sind gerundet. Wo ein Befund wackelt, steht es dabei.

Aufbau: **1–4** allgemeine UX und Verhaltenspsychologie · **5** Lernpsychologie ·
**6** Abgleich mit Recall (was schon umgesetzt ist, was Kandidat wäre) · **7** wie man prüft, ob
Recall gut ist.

---

## 1. Wie Menschen Apps benutzen

- **Krug, *Don't Make Me Think*:** Menschen überfliegen statt zu lesen, nehmen die erste
  brauchbare Option („satisficing“) und wursteln sich durch, statt zu verstehen. Jede Frage im Kopf
  („Wo tippe ich jetzt?“) kostet Aufmerksamkeit. → selbsterklärend, Wörter der Nutzer.
- **Norman, *The Design of Everyday Things*:** Frust entsteht an zwei Lücken: *Wie mache ich das?*
  (Execution) und *Hat es geklappt?* (Evaluation). Werkzeuge: sichtbare Signifier, logisches
  Mapping, sofortiges Feedback, Constraints, ein stimmiges mentales Modell.
- **Nielsens 10 Heuristiken (1994):** Status sichtbar · Sprache der Nutzer · Kontrolle & Rückgängig ·
  Konsistenz/Plattform-Standards · Fehler vermeiden · Wiedererkennen statt Erinnern · Abkürzungen für
  Geübte · minimalistisch · hilfreiche Fehlermeldungen · Hilfe nur falls nötig.
- **Jakob's Law:** Nutzer kennen andere Apps besser als deine; eigene Muster kosten Lernaufwand und
  lohnen sich nur, wenn sie deutlich besser sind.

## 2. Kognitive Gesetze

| Befund | Aussage | Folge |
|---|---|---|
| **Fitts' Law** (1954) | Zeit bis zum Ziel steigt mit Entfernung, sinkt mit Größe | Häufiges groß und unten (Daumen) |
| **Hick-Hyman** (1952) | Entscheidungszeit wächst mit der Zahl der Optionen | Eine Hauptaktion pro Screen |
| **Arbeitsgedächtnis** (Cowan 2001) | ≈ 4 Einheiten, nicht „7 ± 2“ | Nichts merken müssen; vorausfüllen |
| **Antwortzeiten** (Miller 1968, Nielsen 1993) | 0,1 s sofort · 1 s Fluss · 10 s Aufmerksamkeit weg | Tippen reagiert < 100 ms |
| **Aesthetic-Usability** (Kurosu & Kashimura 1995) | Schönes wirkt benutzbarer | Hilft, verdeckt aber Probleme → Aufgaben messen, nicht nur fragen |
| **Gestalt** | Nähe/Ähnlichkeit = Zusammengehörigkeit | Abstand statt Linien |
| **Serielle Position** | Anfang und Ende bleiben hängen | Wichtiges vorn oder hinten |
| **Teslers Gesetz** | Komplexität wandert nur | Die App trägt sie (Defaults), nicht der Nutzer |

## 3. Mobile Ergonomie

- **Hoober (2013):** ≈ 49 % einhändig, meist Daumen; in der Bildschirmmitte am genauesten, an den
  Rändern brauchen Ziele mehr Platz (grob 7 mm Mitte vs. 11–12 mm Rand).
- **Parhi, Karlson & Bederson (2006):** Daumenziele ≥ 9–10 mm, kleinere erhöhen Fehler deutlich.
- Mindestgrößen: Android 48 dp, Apple 44 pt, WCAG 2.2 24 px (AA) bzw. 44 px (AAA).
- Kontrast: Text ≥ 4,5:1 (AA), 7:1 (AAA); bedeutungstragende Umrisse ≥ 3:1.
- Kontext: unterwegs, unterbrochen, einhändig, in der Bahn. Tests am Schreibtisch sind zu optimistisch.

## 4. Verhaltenspsychologie: Motivation und Gewohnheit

- **Fogg Behavior Model (B = MAP):** Verhalten = Motivation × Fähigkeit × Auslöser im selben Moment.
  Motivation schwankt, Einfachheit ist verlässlich → Hürde senken statt Motivation „pushen“.
  *Tiny Habits:* winzig anfangen und an eine bestehende Routine koppeln.
- **Selbstbestimmungstheorie** (Deci & Ryan; Ryan, Rigby & Przybylski 2006): dauerhafte Motivation
  braucht **Autonomie**, **Kompetenz** (sichtbar besser werden) und **Eingebundenheit**.
- **Korrumpierungseffekt** (Deci, Koestner & Ryan 1999): äußere Belohnungen (Punkte, Abzeichen) können
  innere Motivation untergraben – Grund für das XP/Badge-Verbot.
- **Zielsetzung** (Locke & Latham 2002): konkrete, fordernde Ziele *mit Feedback* > „gib dein Bestes“.
- **Wenn-dann-Pläne** (Gollwitzer & Sheeran 2006, Meta-Analyse, d ≈ 0,65): „Wenn ich nach der
  Vorlesung in der Bahn sitze, mache ich einen Sprint.“ Die Situation wird zum Auslöser; einer der
  robustesten Befunde überhaupt.
- **Gewohnheit** (Lally et al. 2010): Median 66 Tage (18–254); **ein ausgelassener Tag schadet kaum**.
- **Gebrochene Serien** (Silverman & Barasch 2023): nach einem Streak-Abbruch sinkt das Engagement
  („jetzt ist es eh egal“). **Notfall-Reserven** (Sharif & Shu 2021): Ziele mit erlaubten
  Auslass-Tagen halten länger. → Wochenrhythmus 5 von 7 statt Tages-Streak.
- **Fresh-Start-Effekt** (Dai, Milkman & Riis 2014): nach Wendepunkten (Montag, Monats-/Semesterbeginn)
  starten Menschen eher neu → Neustarts anbieten, nie Rückstand zeigen.
- **Megastudie** (Milkman et al. 2021, *Nature*, 54 Interventionen, > 60 000 Personen): am besten
  wirkte, die **Rückkehr nach einer Pause** zu belohnen; Experten sagten Effekte schlecht vorher.
- **Zielgradient** (Kivetz, Urminsky & Zheng 2006): kurz vor dem Ziel strengt man sich mehr an.
  **Geschenkter Fortschritt** (Nunes & Drèze 2006): eine angefangene Stempelkarte wird eher voll.
- **Peak-End-Regel** (Kahneman et al. 1993): ein Erlebnis wird nach Höhepunkt und Ende bewertet →
  eine Session nie auf einem Fehler enden lassen; Abschluss mit echtem Fortschritt.
- **Selbstbeobachtung + Feedback** (Michie et al. 2009) wirkt am stärksten in Kombination;
  die BCT-Taxonomie (Michie et al. 2013) listet 93 Verhaltensänderungstechniken.
- **Prokrastination** (Steel 2007, Meta-Analyse; *Temporal Motivation Theory*): Motivation ≈
  Erwartung × Wert / (Impulsivität × Zeit bis zur Belohnung). Ferne Klausuren motivieren kaum →
  den Nutzen von *heute* sichtbar machen („Klausur-Abruf 71 % → 74 %“).

### Nudging – was wirklich trägt

- **Nudge** (Thaler & Sunstein 2008): Wahlumgebung so gestalten, dass das Gute leichter fällt, ohne
  etwas zu verbieten. **EAST** (Behavioural Insights Team): Easy, Attractive, Social, Timely.
- **Defaults** sind der stärkste Hebel (Johnson & Goldstein 2003; Jachimowicz et al. 2019).
- **Ehrlich:** Nach Korrektur des Publikationsbias bleibt von Nudges *allgemein* wenig übrig
  (Mertens et al. 2022 vs. Maier et al. 2022); in echten Nudge-Einheiten waren Effekte ≈ 6× kleiner
  als in Fachartikeln (DellaVigna & Linos 2022). Verlässlich: Defaults und Reibung. Wortspiele: kaum.
- **Choice Overload** (Iyengar & Lepper 2000) ist im Mittel nicht robust (Scheibehenne et al. 2010),
  tritt aber bei komplexen Optionen und unklaren Präferenzen auf (Chernev et al. 2015).
- **Dark Patterns** (Gray et al. 2018; Mathur et al. 2019): Schuldtexte, künstliche Dringlichkeit,
  endloses Weiter – kurzfristig Klicks, langfristig Misstrauen und Vermeiden.
- **Benachrichtigungen** gebündelt zu festen Zeiten senken Stress (Fitz et al. 2019; Kushlev, Proulx
  & Dunn 2016). Ein Erinnerungs-Dauerfeuer macht Lernen zur Pflicht, die man wegwischt.
- **Gamification** wirkt im Mittel klein bis mittel und stark kontextabhängig (Hamari et al. 2014;
  Sailer & Homner 2020) – am ehesten, wenn sie *Kompetenz* sichtbar macht, nicht bloß Punkte verteilt.

## 5. Lernpsychologie (der Kern für Recall)

**Übersichtsarbeit:** Dunlosky et al. (2013) haben zehn Lerntechniken bewertet.
**Hoher Nutzen:** Abrufübung (*practice testing*) und verteiltes Lernen (*distributed practice*).
**Mittel:** Interleaving, elaboratives Fragen, Selbsterklärung.
**Gering:** Markieren, Wiederlesen, Zusammenfassen.
Recall setzt genau auf die beiden mit hohem Nutzen.

| Befund | Kernaussage | Warum | Folge für Recall |
|---|---|---|---|
| **Testing Effect** (Roediger & Karpicke 2006; Karpicke & Blunt 2011) | Abrufen festigt mehr als Wiederlesen oder Concept-Maps | Abruf stärkt die Abrufwege selbst | Frage zuerst, Antwort erst nach Versuch; kein Multiple Choice |
| **Spacing** (Cepeda et al. 2006, Meta-Analyse; Cepeda et al. 2008) | Verteilt schlägt massiert; optimaler Abstand ≈ 10–20 % des Behaltenszeitraums | Vergessen-und-Wiederabrufen stärkt die Spur | FSRS plant die Abstände; Klausur-Priorität richtet sie auf den Klausurtag aus |
| **Erwünschte Schwierigkeiten** (Bjork 1994) | Was sich beim Lernen schwerer anfühlt (Abrufen, Spacing, Mischen), hält länger | Anstrengung beim Abruf = stärkeres Lernen | Nicht alles glatt machen; „Noch nicht“ ist normal, nicht Scheitern |
| **Flüssigkeits-Illusion** (Kornell & Bjork 2008; Koriat) | Lernende halten massiertes Lernen für besser, obwohl gemischtes besser wirkt; Wiedererkennen fühlt sich wie Können an | Vertrautheit ≠ Abrufbarkeit | Antwort nicht zu früh zeigen (1,5-s-Verzögerung); vor dem Aufdecken innerlich festlegen (verdeckter Abruf wirkt wie geschriebener, Smith, Roediger & Karpicke 2013) |
| **Interleaving** (Rohrer & Taylor 2007; Kornell & Bjork 2008) | Gemischte Aufgaben > Blöcke, besonders bei ähnlichen Verfahren | Man lernt *zu unterscheiden, welches* Verfahren passt | Nach dem Einführen innerhalb des Decks mischen; MINT-Kartentyp „Methode erkennen“ |
| **Generation Effect** (Slamecka & Graf 1978) | Selbst Erzeugtes bleibt besser als Gelesenes | Tiefere Verarbeitung | Eigener Satz beim Prüfen |
| **Selbsterklärung / elaboratives Fragen** (Chi et al. 1989; Dunlosky: mittlerer Nutzen) | „Warum stimmt das?“ verknüpft mit Vorwissen | Mehr Abrufwege | „in eigenen Worten“ / „eigenes Beispiel“ als `explanation` |
| **Worked Examples & Fading** (Sweller, Cognitive Load Theory; Renkl & Atkinson 2003) | Anfänger lernen mehr aus Lösungsbeispielen; schrittweises Ausblenden (Backward Fading) führt zum selbstständigen Lösen | Erst Schema aufbauen, dann selbst anwenden | Kartentyp „Lösungsweg“, verdeckt mit wachsendem Erfolg mehr Schritte |
| **Minimum Information Principle** (Woźniak, SuperMemo „20 Regeln“) | Eine Idee pro Karte | Kleine Einheiten sind zuverlässiger abrufbar und planbar | Prompt-Regel „eine Idee pro Karte“; Prüf-Schritt verwirft Schwammiges |
| **Feedback nach dem Test** (Butler & Roediger 2008) | Abruf + korrigierendes Feedback > Abruf allein | Fehler werden überschrieben | Antwort immer zeigen, auch bei „Noch nicht“ |
| **Hyperkorrektur** (Butterfield & Metcalfe 2001) | Mit Überzeugung gemachte Fehler werden nach Feedback besonders gut korrigiert | Überraschung erhöht Aufmerksamkeit | Fehler sind wertvoll; keine Scham-Signale |
| **Pretesting** (Richland, Kornell & Kao 2009) | Sich *vor* dem Lernen an Fragen versuchen hilft, selbst wenn man falsch liegt | Aktiviert Vorwissen, schärft Aufmerksamkeit | Für Recall ungeeignet: das Material kommt erst nach der Vorlesung |
| **Schlaf & Konsolidierung** (Diekelmann & Born 2010) | Schlaf festigt Gelerntes | Reaktivierung im Schlaf | Abendliche Sprints sind sinnvoll; Lerntag beginnt um 4:00 |
| **Pausen** (Biwer et al. 2023) | Feste kurze Pausen (Pomodoro-artig) senken Ermüdung gegenüber selbst gewählten | Weniger Entscheidungen, weniger Überziehen | Sprint-Blöcke à ≈ 5 Min. mit „Block geschafft“ |
| **Handy in Reichweite** (Ward et al. 2017) | Nur die Anwesenheit des Handys senke Kapazität – **Replikationen gemischt** (z. B. Hartmann et al. 2020) | Unsicher | Kein Argument fürs Design; Benachrichtigungen im Sprint trotzdem meiden |
| **FSRS** (Ye et al. 2022; Open-Spaced-Repetition-Benchmark) | Sagt das eigene Vergessen genauer voraus als SM-2 (Anki-Standard) | Modelliert Stabilität, Schwierigkeit, Abrufwahrscheinlichkeit pro Karte | ts-fsrs, später mit eigenen Parametern |

**Was nicht belegt ist (meiden):** Lernstile (visuell/auditiv) – kein Nachweis, dass Unterricht nach
Lernstil besser wirkt (Pashler et al. 2008). „10 % des Gehirns“, Lernpyramide mit Prozentangaben –
Mythen. Growth-Mindset-Interventionen wirken im Mittel nur sehr schwach (Sisk et al. 2018).

## 6. Wie Recall damit umgeht

### Schon umgesetzt (Stand `CLAUDE.md`)

| Prinzip | Umsetzung in Recall |
|---|---|
| Abrufübung, Flüssigkeits-Illusion | Frage bleibt stehen, „Lösung zeigen“ erst nach ≈ 1,5 s voll aktiv (das Stichwort-Feld ist auf Wunsch wieder entfernt) |
| Spacing, Klausurbezug | FSRS mit echter Zeit; Klausur-Priorität nach `gain`; Endspurt |
| Interleaving | Neue Konzepte erst 3 am Stück, dann gemischt im Deck; „Methode erkennen“ |
| Worked Examples, Fading | Lösungsweg-Karten mit Backward Fading |
| Generation / Selbsterklärung | Eigener Satz beim Prüfen als `explanation` |
| Fogg: Fähigkeit vor Motivation | < 1,5 s bis Karte 1; eine Hauptaktion; Tagesziel in Minuten |
| Hick, Entscheidungen sparen | Standard nur „Noch nicht“ / „Gewusst“ |
| Fitts, Daumenzone | Häufige Aktionen unten, ≥ 48 px; Seltenes im ⋯-Menü |
| Peak-End | Session endet nie auf einem Fehler; Abschluss mit echtem Fortschritt + Vorschau |
| Notfall-Reserven statt Streak | Wochenrhythmus 5 von 7, verpasste Tage nicht rot |
| Fresh Start, Rückkehr belohnen | Re-Entry ohne Rückstandszahl, „Willkommen zurück – wir starten leicht“, sichere Karten zuerst |
| Temporal Motivation | „Klausur-Abruf 71 % → 74 %“, Prognose auf dem Dashboard |
| Pausen | Sprint-Blöcke à 5 Min.; Fortschritt zählt Karten, nicht Sekunden |
| Korrumpierungseffekt, Dark Patterns | Verbote: XP, Badges, Konfetti, Schuldtexte, Streaks |
| Minimum Information, Qualität | Kein Direktimport; Prüfen in 10er-Blöcken, Gewicht 1×/2×/3× |
| Kontrolle & Freiheit | Extra-Runden jederzeit; „Später weiter“; Karte im Prüfen korrigierbar |

### Umgesetzt aus den Kandidaten (Dezember 2026)

Mit dem Nutzer abgestimmt; Prüfergebnisse in [`UX-PRUEFUNG.md`](UX-PRUEFUNG.md).

| Kandidat | Umsetzung | Prinzip |
|---|---|---|
| 1. Wenn-dann-Plan | Nach der ersten Session einmal „Wann passt dein Sprint am besten?“ (Nach dem Frühstück · In der Bahn · Nach der Vorlesung · Abends · eigener Moment). Danach steht auf der Startseite ruhig „In der Bahn: ein Sprint“. Änderbar unter Einstellungen → Dein Lernmoment. Nie wieder gefragt. | Gollwitzer & Sheeran 2006; Fogg (Auslöser) |
| 2. Kalibrierung sichtbar | Einstellungen → Erweitert → **Lernbilanz** (letzte 4 Wochen): „Tatsächlich gewusst 88 %, erwartet 90 %“ (ab 30 Wiederholungen; seit 23. Dezember mit dem verglichen, was FSRS für genau diese Wiederholungen erwartet), Lerntage pro Woche, Minuten pro Lerntag vs. Ziel, Anteil hakender Karten – je eine ruhige Zeile, keine Wertung. | SDT (Kompetenz), Flüssigkeits-Illusion, §7-Kennzahlen |
| 4. Wochenanfang als Neustart | Wochenrhythmus zählt die **Kalenderwoche** (Mo–So, Lerntage ab 4:00) statt der letzten 7 Tage: jeden Montag frisch, innerhalb der Woche steigt die Zahl auf 5 zu. Kommende Tage sind nur blass umrandet, nicht „verpasst“. Ohne Extra-Text – der strukturelle Neustart wirkt, Wortspiele kaum. | Dai, Milkman & Riis 2014; Zielgradient |
| Rückkehr belohnen | Erste Session nach ≥ 3 Tagen Pause endet mit „Schön, dass du wieder da bist.“ | Milkman et al. 2021 |

### Bewusst nicht umgesetzt

- **3. Pretesting:** Das Material kommt erst nach der Vorlesung in die App, vorher gibt es nichts zu raten.
  Kurz eingebaut, auf Wunsch des Nutzers wieder entfernt.
- **6. Pause nach überraschenden Fehlern:** „Noch nicht“ wird erst gedrückt, wenn die Antwort schon
  gelesen ist – das Feedback ist also bereits da, ein weiterer Halt kostet nur einen Tipp. Ebenfalls
  wieder entfernt; die Erklärung bleibt wie bisher per „Erklärung ›“ erreichbar.
- **5. Tägliche Erinnerung:** Eine PWA ohne Server kann keine Benachrichtigung zu einer festen Uhrzeit
  zuverlässig auslösen (Notification Triggers sind eingestellt; Periodic Background Sync feuert, wann der
  Browser will – womöglich nachts). Eine Erinnerung zur falschen Zeit ist genau das Dauerfeuer, das man
  wegwischt. Der Wenn-dann-Plan koppelt den Sprint stattdessen an einen echten Moment des Tages – der
  stärker belegte Hebel, ohne Berechtigung. Neu prüfen, falls je ein Sync-Server dazukommt.

### Platzierung nach Häufigkeit (Dezember 2026)

Je öfter, desto näher am Daumen; je seltener, desto leiser. Die Häufigkeiten sind geschätzt, nicht gemessen.

| Wie oft | Was | Wo |
|---|---|---|
| Hunderte Male am Tag | Lösung zeigen, Noch nicht / Gewusst | Unten, groß, immer gleiche Stelle |
| Täglich | Sprint, Extra-Runde | Startseite, einzige Hauptaktion |
| Etwa wöchentlich | Skript importieren, prüfen, Karte anlegen | Navigation bzw. unten im Fach |
| Alle paar Wochen | Sicherung speichern | Hinweis auf der Startseite, zweiter Block der Einstellungen |
| Alle paar Wochen | Karten mit KI verbessern | ⋯ im Fach, dazu ein Link neben dem Filter „Hakt immer wieder“ |
| Einmal pro Semester und Fach | Klausurdatum | Einmal gefragt, danach eine Zeile im Fach (selten, aber folgenreich) |
| Ein- bis zweimal überhaupt | Aus Anki übernehmen, Sicherung laden, Gemini-Key | ⋯ im Import (sichtbar, solange die App leer ist) bzw. weiter unten in den Einstellungen |

### Neuere Studien (Nachtrag Dezember 2026, nach Abstracts und Zusammenfassungen)

- **Verteiltes Lernen im echten Unterricht:** d = 0,54 (Mawson & Kang 2025), in Mathe kleiner, g = 0,28
  (Murray, Horner & Göbel 2025). Verteiltes gegenüber massiertem Abrufen g = 0,74, meist im Labor
  (Latimier et al. 2021). → Bestätigt FSRS und Abrufen; keine Änderung.
- **Kurze Pausen (≤ 10 Min.):** etwas mehr Energie (d = 0,36) und weniger Müdigkeit (d = 0,35), aber kein
  gesicherter Leistungsgewinn (Albulescu et al. 2022). → Blockende bleibt ein Angebot, keine Pflichtpause.
- **Wechselnder Zusammenhang beim Abruf** (Smith & Handy 2014; PNAS 2024 zu wechselnden Hinweisen): beim Üben schwerer,
  später besser behalten. Das Anki-Handbuch warnt: Kommt Stoff immer in derselben Reihenfolge, errät man die Antwort
  leichter aus dem Zusammenhang und behält sie schlechter. Direkt für Karteikarten-Apps ist es kaum untersucht. → Abfolge wechselt.
- **Erklärung statt nur richtiger Antwort** (Butler, Godbole & Marsh 2013): bei denselben Fragen gleich gut, bei neuen
  Anwendungsfragen besser. → Nach einem Fehler ist die Erklärung offen.
- **Mehrmals am selben Tag** (Rawson et al. 2018): Dreimal statt einmal gewusst hilft nach einer Woche, der Vorsprung
  verschwindet aber nach drei weiteren Lerntagen. → Einmal gewusst reicht für heute, der nächste Abruf kommt an einem anderen Tag. Dieses eine Mal gehört
  aber dazu: „Noch nicht“-Karten kommen auch nach Ablauf der Zeit noch zurück.
- **Leichtes am Anfang oder Ende** (Finn & Miele 2016, 2021): Eine schwere Runde wird dadurch lieber wiederholt, egal ob 5, 10
  oder 15 leichte zu 30 schweren kommen; in der Mitte hilft es Erwachsenen nicht. Gemessen ist die Vorliebe, nicht das Behalten.
  → 1 bis 2 sichere Karten am Anfang, 5 nach einer Pause, Ende auf einer gekonnten. Mehr braucht es nicht, weil fällige Karten
  ohnehin zu etwa 90 % gewusst werden.
- **Anstrengung wird als schlechtes Lernen missdeutet** (Kirk-Johnson et al. 2019). → Kein Zusatztext im Sprint;
  ehrlicher Fortschritt steht auf dem Abschluss-Screen.

## 7. Wie man prüft, ob Recall gut ist

**Was „gut“ heißt** (ISO 9241-11): effektiv (geschafft?), effizient (wie schnell, wie viele Fehler?),
zufriedenstellend. Für eine Lern-App zusätzlich: **lernt man wirklich mehr** und **bleibt man dran**?

### Ohne Testpersonen

- **Heuristische Evaluation** (Nielsen & Molich 1990): jeden Screen gegen die 10 Heuristiken prüfen.
  Eine Person findet ≈ ein Drittel der Probleme, 3–5 Prüfer den Großteil.
- **Cognitive Walkthrough** (Wharton et al. 1994): pro Schritt einer Kernaufgabe fragen: Will ich das
  hier? Sehe ich die Aktion? Verbinde ich sie mit meinem Ziel? Merke ich, dass es geklappt hat?
- **Tipps zählen** (vereinfachtes Keystroke-Level Model, Card, Moran & Newell 1980): Tipps und Sekunden
  je Kernaufgabe vorher/nachher.
- **Lighthouse** (Chrome DevTools): Performance, Barrierefreiheit, Best Practices, PWA.
  **Core Web Vitals:** LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1. Für Recall zusätzlich: **App-Start bis
  Karte 1 < 1,5 s** (auf dem Handy, Kaltstart, offline).
- **Barrierefreiheit:** mit TalkBack einen Sprint machen; Schrift auf 200 %; Kontrast-Test (existiert).

### Mit Testpersonen

- **Usability-Test mit lautem Denken** (Nielsen & Landauer 1993): 3–5 Personen pro Runde decken die
  meisten großen Probleme auf; lieber mehrere kleine Runden (Krug: 3 Personen, einmal im Monat).
  Nichts erklären, nur zuschauen.
- **First-Click-Test** (Bailey & Wolfson 2009): stimmt der erste Tipp, wird die Aufgabe meist
  geschafft (≈ 87 % vs. ≈ 46 %).
- **5-Sekunden-Test:** Dashboard 5 s zeigen – „Was kannst du hier machen?“
- **Fragebögen:** **SEQ** nach jeder Aufgabe (1 Frage, 7 Stufen, Mittel ≈ 5,5); **SUS** am Ende
  (10 Fragen, Mittel 68, ab ≈ 80 gut); **NASA-TLX** für die Belastung im Sprint.
- **Tagebuch** (1–2 Wochen eigene Nutzung): jeden Tag eine Zeile – wo hat es gehakt, wann hatte ich
  keine Lust und warum?

### Kernaufgaben für Recall

1. App öffnen und einen Sprint starten
2. Karten bewerten, Erklärung aufklappen, eine Karte bearbeiten oder aussetzen
3. Material importieren (Prompt kopieren → Chat → Antwort einfügen) und einen 10er-Block prüfen
4. Fach mit Klausurdatum anlegen und die Prognose verstehen
5. Nach einer Woche Pause wieder einsteigen
6. Sicherung speichern und (auf Testgerät) wieder laden

### Lern-Kennzahlen (alles lokal, aus `ReviewLog`)

| Kennzahl | Gut, wenn | Warum |
|---|---|---|
| **Tatsächliche Trefferquote** | ≈ erwartete ± 0,03 (für fällige Karten: 0,9) | Sonst ist das Modell schlecht kalibriert (zu leicht/zu schwer) |
| **Log-Loss / Kalibrierung** des FSRS-Modells | sinkt nach dem Nachjustieren | Sagt das eigene Vergessen voraus |
| **Lerntage pro Woche** | ≥ 5 von 7 über Wochen stabil | Gewohnheit statt Kraftakt |
| **Minuten pro Tag vs. Ziel** | nahe am Ziel, selten weit drüber | Überziehen → Ermüdung, später Abbruch |
| **Leech-Anteil** (≥ 4 Lapses) | klein und sinkend | Viele Leeches = schlecht formulierte Karten |
| **Rückkehr nach Pausen** | kommt zurück, Re-Entry-Session wird beendet | Wichtigster Abbruch-Moment |
| **Klausurergebnis** vs. Prognose | Prognose eher vorsichtig | Ehrliche Prognosen erhalten Vertrauen |

**Achtung Expert Blindness:** Als Entwickler und einziger Nutzer siehst du eigene Hürden nicht mehr.
Mindestens 3 Personen, die Recall nicht kennen, die Kernaufgaben 1–4 machen lassen.

## Quellen (Auswahl)

Butler, Godbole & Marsh 2013 · Rawson et al. 2018 · Smith & Handy 2014 ·
Albulescu et al. 2022 · Kirk-Johnson et al. 2019 · Latimier et al. 2021 · Mawson & Kang 2025 ·
Murray, Horner & Göbel 2025 ·
Bailey & Wolfson 2009 · Biwer et al. 2023 · Bjork 1994 · Brooke 1996 · Butler & Roediger 2008 ·
Butterfield & Metcalfe 2001 · Card, Moran & Newell 1980 · Cepeda et al. 2006, 2008 · Chernev et al. 2015 ·
Chi et al. 1989 · Cowan 2001 · Dai, Milkman & Riis 2014 · Deci, Koestner & Ryan 1999 ·
DellaVigna & Linos 2022 · Diekelmann & Born 2010 · Dunlosky et al. 2013 · Fitts 1954 · Fitz et al. 2019 ·
Fogg 2009/2019 · Gollwitzer & Sheeran 2006 · Gray et al. 2018 · Hamari et al. 2014 · Hartmann et al. 2020 ·
Hick 1952 · Hoober 2013 · Jachimowicz et al. 2019 · Johnson & Goldstein 2003 · Kahneman et al. 1993 ·
Karpicke & Blunt 2011 · Kivetz, Urminsky & Zheng 2006 · Kornell & Bjork 2008 · Krug 2014 ·
Kushlev, Proulx & Dunn 2016 · Lally et al. 2010 · Locke & Latham 2002 · Maier et al. 2022 · Mathur et al. 2019 ·
Mertens et al. 2022 · Michie et al. 2009, 2013 · Milkman et al. 2021 · Nielsen 1993, 1994 ·
Nielsen & Landauer 1993 · Nielsen & Molich 1990 · Norman 2013 · Nunes & Drèze 2006 ·
Parhi, Karlson & Bederson 2006 · Pashler et al. 2008 · Renkl & Atkinson 2003 ·
Richland, Kornell & Kao 2009 · Roediger & Karpicke 2006 · Rohrer & Taylor 2007 ·
Ryan, Rigby & Przybylski 2006 · Sailer & Homner 2020 · Scheibehenne et al. 2010 · Sharif & Shu 2021 ·
Silverman & Barasch 2023 · Sisk et al. 2018 · Slamecka & Graf 1978 · Steel 2007 · Sweller 1988 ·
Thaler & Sunstein 2008 · Ward et al. 2017 · Wharton et al. 1994 · Woźniak 1999 · Ye et al. 2022
