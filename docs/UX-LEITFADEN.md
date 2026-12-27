# UX- und Lern-Leitfaden für Recall

Hintergrund für Design-Entscheidungen, kein Regelwerk: Verbindlich ist [`AGENTS.md`](../AGENTS.md).
Studien sind aus dem Gedächtnis zusammengefasst; Autoren und Kernaussagen stimmen, Prozentzahlen
sind gerundet. Wo ein Befund wackelt, steht es dabei.

Aufbau: **1–4** allgemeine UX und Verhaltenspsychologie · **5** Lernpsychologie ·
**6** wo die Befunde in Recall stecken · **7** wie man prüft, ob Recall gut ist.
Verworfene Ideen stehen in [`ENTSCHEIDUNGEN.md`](ENTSCHEIDUNGEN.md) unter „Geprüft und verworfen“.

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
  Vorlesung in der Bahn sitze, lerne ich eine Runde.“ Die Situation wird zum Auslöser; einer der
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
- **Neuheit nutzt sich ab** (Rodrigues et al. 2022, 756 Studierende, 14 Wochen): Der Effekt spielerischer
  Elemente sank nach vier Wochen für zwei bis sechs Wochen und erholte sich danach zum Teil. Schöne
  Bewegungen sind also ein Anschub, tragen muss das Lernen selbst.
- **Erinnerungen, nur aus Suchauszügen:** Duolingo gewann mit besser ausgewählten Mitteilungen 0,5 % mehr
  tägliche Nutzer (Yancey & Settles 2020, eigene Leute). Lernplaner und wöchentliche Nachrichten brachten
  über 9000 Studierenden etwas mehr Lernzeit, aber keine besseren Noten (Oreopoulos et al. 2018).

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
| **Flüssigkeits-Illusion** (Kornell & Bjork 2008; Koriat) | Lernende halten massiertes Lernen für besser, obwohl gemischtes besser wirkt; Wiedererkennen fühlt sich wie Können an | Vertrautheit ≠ Abrufbarkeit | Antwort nicht aus Versehen zeigen (0,7 s Verzögerung); vor dem Aufdecken innerlich festlegen (verdeckter Abruf wirkt wie geschriebener, Smith, Roediger & Karpicke 2013) |
| **Interleaving** (Rohrer & Taylor 2007; Kornell & Bjork 2008) | Gemischte Aufgaben > Blöcke, besonders bei ähnlichen Verfahren | Man lernt *zu unterscheiden, welches* Verfahren passt | Nach dem Einführen innerhalb des Decks mischen; MINT-Kartentyp „Methode erkennen“ |
| **Generation Effect** (Slamecka & Graf 1978) | Selbst Erzeugtes bleibt besser als Gelesenes | Tiefere Verarbeitung | Eigener Satz beim Prüfen |
| **Selbsterklärung / elaboratives Fragen** (Chi et al. 1989; Dunlosky: mittlerer Nutzen) | „Warum stimmt das?“ verknüpft mit Vorwissen | Mehr Abrufwege | „in eigenen Worten“ / „eigenes Beispiel“ als `explanation` |
| **Worked Examples & Fading** (Sweller, Cognitive Load Theory; Renkl & Atkinson 2003) | Anfänger lernen mehr aus Lösungsbeispielen; schrittweises Ausblenden (Backward Fading) führt zum selbstständigen Lösen | Erst Schema aufbauen, dann selbst anwenden | Kartentyp „Lösungsweg“, verdeckt mit wachsendem Erfolg mehr Schritte |
| **Minimum Information Principle** (Woźniak, SuperMemo „20 Regeln“) | Eine Idee pro Karte | Kleine Einheiten sind zuverlässiger abrufbar und planbar | Prompt-Regel „eine Idee pro Karte“; Prüf-Schritt verwirft Schwammiges |
| **Feedback nach dem Test** (Butler & Roediger 2008) | Abruf + korrigierendes Feedback > Abruf allein | Fehler werden überschrieben | Antwort immer zeigen, auch bei „Noch nicht“ |
| **Hyperkorrektur** (Butterfield & Metcalfe 2001) | Mit Überzeugung gemachte Fehler werden nach Feedback besonders gut korrigiert | Überraschung erhöht Aufmerksamkeit | Fehler sind wertvoll; keine Scham-Signale |
| **Pretesting** (Richland, Kornell & Kao 2009) | Sich *vor* dem Lernen an Fragen versuchen hilft, selbst wenn man falsch liegt | Aktiviert Vorwissen, schärft Aufmerksamkeit | Für Recall ungeeignet: das Material kommt erst nach der Vorlesung |
| **Schlaf & Konsolidierung** (Diekelmann & Born 2010) | Schlaf festigt Gelerntes | Reaktivierung im Schlaf | Abendliche Runden sind sinnvoll; Lerntag beginnt um 4:00 |
| **Pausen** (Biwer et al. 2023, Smits et al. 2025) | Gemischte Ergebnisse zur Ermüdung, keine optimale Rundendauer belegt | Wann eine Pause hilft, ist verschieden | Kein fester Halt, aufhören geht jederzeit und der Rest wartet |
| **Handy in Reichweite** (Ward et al. 2017) | Nur die Anwesenheit des Handys senke Kapazität – **Replikationen gemischt** (z. B. Hartmann et al. 2020) | Unsicher | Kein Argument fürs Design; Benachrichtigungen beim Lernen trotzdem meiden |
| **FSRS** (Ye et al. 2022; Open-Spaced-Repetition-Benchmark) | Sagt das eigene Vergessen genauer voraus als SM-2 (Anki-Standard) | Modelliert Stabilität, Schwierigkeit, Abrufwahrscheinlichkeit pro Karte | ts-fsrs, ab 1000 Bewertungen mit eigenen Parametern |

**Was nicht belegt ist (meiden):** Lernstile (visuell/auditiv) – kein Nachweis, dass Unterricht nach
Lernstil besser wirkt (Pashler et al. 2008). „10 % des Gehirns“, Lernpyramide mit Prozentangaben –
Mythen. Growth-Mindset-Interventionen wirken im Mittel nur sehr schwach (Sisk et al. 2018).

## 6. Wo die Befunde in Recall stecken

| Prinzip | Umsetzung in Recall |
|---|---|
| Abrufübung, Flüssigkeits-Illusion | Frage bleibt stehen, „Antwort zeigen“ erst nach 0,7 s voll aktiv |
| Spacing, Klausurbezug | FSRS mit echter Zeit; Klausur-Priorität nach `gain`; Endspurt |
| Interleaving | Neue Konzepte erst 3 am Stück, dann gemischt im Fach; „Methode erkennen“ |
| Worked Examples, Fading | Lösungsweg-Karten, die mit wachsendem Erfolg mehr Schritte verdecken |
| Generation, Selbsterklärung | Eigener Satz beim Prüfen als Erklärung |
| Fogg: Fähigkeit vor Motivation | < 1,5 s bis Karte 1; eine Hauptaktion; Tagesziel in Minuten |
| Fogg: Auslöser, Wenn-dann-Pläne | Nach der ersten Runde einmal gefragt, wann man lernt; danach steht der Moment ruhig auf der Startseite, änderbar unter „Wann du lernst“, dort auch ein zweiter für Tage ohne den ersten |
| Hick, Entscheidungen sparen | Standard nur „Noch nicht“ und „Gewusst“ |
| Fitts, Daumenzone | Häufige Aktionen unten, ≥ 48 px; Seltenes im ⋯-Menü |
| Peak-End | Eine Runde endet nie auf einem Fehler; Abschluss mit echtem Fortschritt und Ausblick; ist der Tag geschafft, schließt „Fertig für heute“ den Karteikasten |
| Notfall-Reserven statt Streak | Wochenrhythmus 5 von 7, verpasste Tage nicht rot |
| Fresh Start, Zielgradient | Kalenderwoche ab Montag statt der letzten 7 Tage: jeden Montag frisch, innerhalb der Woche steigt die Zahl auf 5 zu |
| Rückkehr belohnen | Start nach einer Pause ohne Rückstandszahl, sichere Karten zuerst, am Ende „Schön, dass du wieder da bist.“ |
| Temporal Motivation | Abruf am Klausurtag vorher und nachher, Prognose auf der Startseite |
| Selbstbestimmung (Kompetenz) | Lernbilanz unter Erweitert: tatsächlich gewusst gegenüber dem, was FSRS erwartet hat, Lerntage, Minuten, immer wieder vergessene Karten, ohne Wertung |
| Pausen | Je Fach eine Runde ohne Halt, jederzeit unterbrechbar; der Fortschritt zählt, was geschafft ist, nicht Sekunden |
| Korrumpierungseffekt, Dark Patterns | Verbote: Punkte, Abzeichen, Konfetti, Schuldtexte, Serien |
| Minimum Information, Qualität | Kein Direktimport; Prüfen in 10er-Blöcken, drei Stufen Wichtigkeit |
| Kontrolle und Freiheit | Extra-Runden jederzeit, jede Antwort und jede Prüfung lässt sich zurücknehmen |

### Platzierung nach Häufigkeit

Je öfter, desto näher am Daumen; je seltener, desto leiser. Die Häufigkeiten sind geschätzt, nicht gemessen.

| Wie oft | Was | Wo |
|---|---|---|
| Hunderte Male am Tag | Antwort zeigen, Noch nicht, Gewusst | Unten, groß, immer gleiche Stelle |
| Täglich | Runde, Extra-Runde | Startseite, einzige Hauptaktion |
| Etwa wöchentlich | Karten erstellen, prüfen | „Erstellen“ in der Navigation, „Prüfen“ als Reiter auf der Startseite, beides auch im Fach |
| Alle paar Wochen | Sicherung speichern | Hinweis auf der Startseite, erste Zeile nach der Lernzeit in den Einstellungen |
| Alle paar Wochen | Karten mit KI verbessern | „Erstellen“ und ⋯ im Fach, dazu ein Link neben dem Filter „Immer wieder vergessen“ und unter „Woran hakt es?“ |
| Alle paar Wochen, nach schlechten Runden | Woran hakt es? | Zugeklappte Zeile auf dem Abschluss, ⋯ im Fach |
| Einmal pro Semester und Fach | Klausurdatum | Einmal gefragt, danach eine Zeile im Fach (selten, aber folgenreich) |
| Ein- bis zweimal überhaupt | Aus Anki übernehmen, Sicherung laden, Gemini-Key | ⋯ unter „Erstellen“ (sichtbar, solange die App leer ist) bzw. weiter unten in den Einstellungen |

### Neuere Studien (Nachtrag Dezember 2026, nach Abstracts und Zusammenfassungen)

- **Verteiltes Lernen im echten Unterricht:** d = 0,54 (Mawson & Kang 2025), in Mathe kleiner, g = 0,28
  (Murray, Horner & Göbel 2025). Verteiltes gegenüber massiertem Abrufen g = 0,74, meist im Labor
  (Latimier et al. 2021). → Spricht für verteilte Abrufe. Die Überlegenheit eines bestimmten Algorithmus folgt daraus nicht.
- **Kurze Pausen (≤ 10 Min.):** etwas mehr Energie (d = 0,36) und weniger Müdigkeit (d = 0,35), aber kein
  gesicherter Leistungsgewinn (Albulescu et al. 2022). → Das Ende einer Runde bleibt ein Angebot, keine Pflichtpause.
- **Wechselnder Zusammenhang beim Abruf** (Smith & Handy 2014; PNAS 2024 zu wechselnden Hinweisen): beim Üben schwerer,
  später besser behalten. Das Anki-Handbuch warnt: Kommt Stoff immer in derselben Reihenfolge, errät man die Antwort
  leichter aus dem Zusammenhang und behält sie schlechter. Direkt für Karteikarten-Apps ist es kaum untersucht. → Abfolge wechselt.
- **Erklärung statt nur richtiger Antwort** (Butler, Godbole & Marsh 2013): bei denselben Fragen gleich gut, bei neuen
  Anwendungsfragen besser. → Nach einem Fehler ist die Erklärung offen.
- **Zeit pro Runde.** [Biwer et al. 2023](https://doi.org/10.1111/bjep.12593) verglichen bei 87 Studierenden
  12 Min. Lernen mit 3 Min. Pause, 24 mit 6 sowie selbst gewählte Pausen. Bei festen Pausen war die berichtete
  Ermüdung geringer. [Smits et al. 2025](https://doi.org/10.3390/bs15070861) fanden bei 94 Studierenden über
  zwei Stunden keinen generellen Vorteil von Pomodoro oder Flowtime für die Aufgabenerledigung. Beide Arbeiten
  lassen offen, wie lange eine Karteikartenrunde für langfristiges Behalten dauern sollte. Fünf Minuten sind
  eine Bedienentscheidung. Man kann mehrere Runden am Stück lernen.
- **Wann dieselbe Karte wiederkommt.** [Kornell 2009](https://web.williams.edu/Psychology/Faculty/Kornell/Publications/Kornell.2009b.pdf)
  fand bei Vokabelkarten Vorteile größerer Abstände zwischen Wiederholungen. Kleine Runden sollen deshalb
  verschiedene Karten enthalten. Dieselben fünf Karten immer wieder durchzugehen verkürzt die Abstände.
  [Rawson et al. 2018](https://doi.org/10.1037/xap0000146) zeigten Vorteile des Wiederlernens über mehrere Termine.
  In ihren Versuchen wurde der Einfluss der anfänglichen Abstände durch spätere Übung kleiner.
- **Wie oft richtig?** [Rawson und Dunlosky 2011](https://doi.org/10.1037/a0023956) verglichen bei 533 Studierenden
  ein bis vier korrekte Abrufe von Begriffen beim ersten Lernen. Für ihr Material empfahlen sie drei richtige
  Abrufe und drei spätere, weit auseinanderliegende Wiederlerntermine. Die Vorteile zusätzlicher Erfolge am Anfang
  nahmen bei mehr Wiederlernterminen ab. Recall verteilt die knappe Zeit auf mehrere Karten und zeigt eine einmal
  gewusste Karte am nächsten Lerntag zuerst. Ohne dieses Wiedersehen wäre einmal zu wenig: Bei
  [Karpicke & Roediger 2008](https://pubmed.ncbi.nlm.nih.gov/18276894/) blieben nach einer Woche etwa 35 statt 80 %
  der Vokabeln, wenn man sie nach dem ersten Erfolg weglegte. Das ist ein Kompromiss. Einen Vorteil dieser konkreten App-Regel
  gegenüber drei richtigen Abrufen müsste man bei gleichem Zeitbudget eigens messen.
- **Leichtes am Anfang oder Ende** (Finn & Miele 2016, 2021): Eine schwere Runde wird dadurch lieber wiederholt, egal ob 5, 10
  oder 15 leichte zu 30 schweren kommen; in der Mitte hilft es Erwachsenen nicht. Gemessen ist die Vorliebe, nicht das Behalten.
  → 1 bis 2 sichere Karten am Anfang, 5 nach einer Pause, Fehler zum Schluss erneut üben, soweit noch Versuche übrig sind.
- **Erkennbare Knöpfe** ([Nielsen Norman Group 2017](https://nngroup.com/articles/flat-ui-less-attention-cause-uncertainty), Blickmessung):
  Auf Seiten mit schwach erkennbaren Bedienelementen dauerte das Finden 22 % länger. Einwand: Sie hatten teils auch weniger
  Kontrast. → Hauptaktion und Antworten mit fester Kante, alles andere flach.
- **Rückmeldung mit viel Effekt** ([Kao et al. 2024](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d),
  1699 Personen, ein Spiel): Bewusst übertriebene Effekte senkten das Gefühl, etwas zu bewirken und zu können. → Deutlich, aber schlicht.
- **Unterbrochene Aufgaben** ([Ghibellini & Meier 2025](https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html),
  Metaanalyse): Menschen nehmen sie meist von selbst wieder auf, erinnern sie aber nicht besser. → „Weiter (N Min.)“ statt einer Strafe.
- **Gewohnheiten hängen am Ort** ([Wood, Tam & Guerrero Witt 2005](https://pubmed.ncbi.nlm.nih.gov/15982113/), 115 Studierende beim
  Wechsel der Hochschule): Sie hielten, wo der Zusammenhang gleich blieb. → In den Ferien hilft ein eigener Moment unter „Wann du lernst“.
- **Anstrengung wird als schlechtes Lernen missdeutet** (Kirk-Johnson et al. 2019). → Kein Zusatztext beim Lernen;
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
- **Barrierefreiheit:** mit TalkBack eine Runde lernen; Schrift auf 200 %; Kontrast-Test (existiert).

### Mit Testpersonen

- **Usability-Test mit lautem Denken** (Nielsen & Landauer 1993): 3–5 Personen pro Runde decken die
  meisten großen Probleme auf; lieber mehrere kleine Runden (Krug: 3 Personen, einmal im Monat).
  Nichts erklären, nur zuschauen.
- **First-Click-Test** (Bailey & Wolfson 2009): stimmt der erste Tipp, wird die Aufgabe meist
  geschafft (≈ 87 % vs. ≈ 46 %).
- **5-Sekunden-Test:** Dashboard 5 s zeigen – „Was kannst du hier machen?“
- **Fragebögen:** **SEQ** nach jeder Aufgabe (1 Frage, 7 Stufen, Mittel ≈ 5,5); **SUS** am Ende
  (10 Fragen, Mittel 68, ab ≈ 80 gut); **NASA-TLX** für die Belastung beim Lernen.
- **Tagebuch** (1–2 Wochen eigene Nutzung): jeden Tag eine Zeile – wo hat es gehakt, wann hatte ich
  keine Lust und warum?

### Kernaufgaben für Recall

1. App öffnen und eine Runde starten
2. Karten bewerten, Erklärung aufklappen, eine Karte bearbeiten oder aussetzen
3. Karten aus einem Skript erstellen (Prompt kopieren → Chat → Antwort einfügen) und einen 10er-Block prüfen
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
| **Anteil immer wieder vergessener Karten** (`slippingCards`) | klein und sinkend | Viele davon = schlecht formulierte Karten |
| **Rückkehr nach Pausen** | kommt zurück, die erste Runde wird beendet | Wichtigster Abbruch-Moment |
| **Klausurergebnis** vs. Prognose | Prognose eher vorsichtig | Ehrliche Prognosen erhalten Vertrauen |

**Achtung Expert Blindness:** Als Entwickler und einziger Nutzer siehst du eigene Hürden nicht mehr.
Mindestens 3 Personen, die Recall nicht kennen, die Kernaufgaben 1–4 machen lassen.

## Quellen (Auswahl)

Butler, Godbole & Marsh 2013 · Ghibellini & Meier 2025 · Hausman & Kornell 2014 · Kao et al. 2024 · Kim et al. 2019 ·
Oreopoulos et al. 2018 · Rodrigues et al. 2022 · Yancey & Settles 2020 ·
Wood, Tam & Guerrero Witt 2005 · Rawson et al. 2018 · Smith & Handy 2014 ·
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
