# Entscheidungen und Gründe

Was mit dem Nutzer abgestimmt wurde, warum es so ist und was ausprobiert und verworfen wurde. Die Regeln in Kurzform stehen in [`AGENTS.md`](../AGENTS.md); widersprechen sich beide, gilt `AGENTS.md`. Zahlen in Klammern wie „(3.4)“ meinen deren Abschnitte.

- **Vor einer Änderung** den Abschnitt zum Bereich lesen. Nichts davon ohne Rückfrage zurückdrehen.
- **Nach einer Änderung** hier eintragen: was, warum, was verworfen wurde. Den alten Satz ersetzen, keinen zweiten anhängen.
- Im Code verweist „§10“ auf diese Datei. „Sprint“ und „Import“ sind Namen aus dem Code, in der Oberfläche heißt es „Runde“ und „Erstellen“.

Inhalt: Lernplan und Bewertung, Karten erstellen und prüfen, Oberfläche, Texte und Wörter, Daten und Technik, Geprüft und verworfen.

## Lernplan und Bewertung

### Tagesziel und Reihenfolge der Fächer

- Echte Minuten (3.4): Das Tagesziel ist Lernzeit, nicht geschätzte Kartenzahl. Gezählt wird nur sichtbare Zeit, pro Karte höchstens 90 s. Ein Block dauert 5 Min. (oder den Rest) und endet nach der Karte, mit der die Zeit um ist, offene „Noch nicht“-Karten noch eingerechnet (3.6). Das Tempo ist der Mittelwert, nicht der Median.
- Welches Fach als Nächstes (3.3/3.4, auf Wunsch geprüft, Dez. 2026, `byBenefit` in `plan.ts`): Vorn steht das Fach, dessen nächste Runde am meisten Abruf für seinen Klausurtag bringt (derselbe `gain` wie innerhalb eines Fachs), ohne Klausur für in 30 Tagen. Startseite, „Weiter“ und „Etwa N Karten“ nutzen dieselbe Reihenfolge. Vorher zählte nur das Datum, und „Weiter“ blieb im selben Fach: Bei gleichem Klausurtag bekam ein Fach fast die ganze Zeit. Simulation über 40 Tage mit 15 Min. am Tag und vielen neuen Karten: 97 und 79 % vorher, jetzt beide 94 %. Im Endspurt geht die Klausur vor; ein Fach, dessen Klausur vorbei ist, kommt zuletzt.
  - Ebenfalls simuliert und nicht gebaut, weil es nichts bringt: Obergrenze für neue Karten vor Klausuren, fester Wechsel zwischen den Fächern. Fällige Karten werden nicht zusätzlich nach Themen gemischt: Bei Texten und Wörtern ist der Nutzen nicht belegt (Brunmair & Richter 2019).
- Gewicht abgeschwächt (3.3/3.5, auf Wunsch): „Normal“ / „Wichtig“ / „Sehr wichtig“ zählen 1 / 1,5 / 2 statt 1 / 2 / 3 (`importance` in `core/priority.ts`), in Reihenfolge und angezeigtem Klausur-Abruf gleich. Grund: In der Simulation (177 Karten, knappe Zeit) kamen sehr wichtige Karten zwei- bis viermal so oft; die normalen verloren mehr Abruf, als die wichtigen gewannen. Die Regel „Gewicht 3 spätestens 5 Tage vorher“ bleibt.

### Bewerten und Wiederkommen

- Bewertung (3.2): Standard sind nur „Noch nicht“ / „Gewusst“; „Mühsam gewusst“ / „Sofort gewusst“ lassen sich unter Einstellungen → Erweitert einschalten. Grund: FSRS kommt mit Bestanden/Nicht bestanden fast gleich gut aus, „Mühsam“ wird oft statt „Noch nicht“ gedrückt, und es ist eine Entscheidung weniger pro Karte.
  - Die beiden Knöpfe wiegen gleich viel (auf Wunsch): gleiche Größe und Helligkeit, „Noch nicht“ rot, „Gewusst“ grün, seit dem 25. Dezember 2026 kräftig und am Tag wie in der Nacht gleich (`GradeButton`, gleiches Gewicht per Test). Vorher war nur „Gewusst“ gefüllt und zog den Daumen an; wer zu oft „Gewusst“ tippt, verfälscht die Abstände. Rot gibt es nur an diesem Knopf, nie an Karten, Zahlen oder Texten.
- In-Session-Relearning (3.6): Eine Karte mit „Noch nicht“ kommt nach 5 anderen Karten wieder, bis sie einmal gewusst ist (höchstens 4× pro Session), auch wenn die 5 Minuten schon um sind (auf Wunsch, `wrapUp`): Dann kommen nur noch diese Karten. Vorher kam bei Zeitablauf nur eine zurück; bei einem Viertel neuer Karten blieb in 6 von 10 Runden mindestens eine offen. Kostet im Schnitt eine Karte mehr je Runde. Das Ende auf einer zuvor falschen Karte bleibt.
  - Runde vorzeitig beendet (geprüft auf Wunsch, 25. Dezember 2026): Offene „Noch nicht“-Karten stehen in der nächsten Runde des Fachs vorn, sobald ihr Schritt von Minuten um ist, nicht nach einer Pause (3.5) und nicht im Endspurt. Eine Grenze pro Tag gibt es nicht (auf Wunsch „wie FSRS oder Anki“): In Anki haben Karten in Lernschritten [immer Vorrang](https://forums.ankiweb.net/t/learning-times-cut-short/60694). Vorher zählte bei Fächern mit Klausur nur der `gain`, und der ist kurz nach einem Fehler sehr klein: Die Karte kam oft erst nach vielen Tagen wieder.
  - **Einmal oder zweimal „Gewusst“?** (gefragt am 25. Dezember 2026) Es bleibt bei einmal je Tag, dafür steht die Karte am nächsten Lerntag vorn (`learningRank` in `scheduler.ts`). Anki verlangt mit seinen voreingestellten Schritten (1 und 10 Min.) zweimal, aber nur bei neuen Karten; für FSRS empfehlen die Entwickler [einen einzigen Schritt](https://github.com/open-spaced-repetition/fsrs4anki/blob/main/docs/tutorial.md). Mehr richtige Abrufe am ersten Tag helfen, wenn danach nichts mehr kommt ([Karpicke & Roediger 2008](https://pubmed.ncbi.nlm.nih.gov/18276894/)). Folgen weitere Lerntage, schrumpft der Vorteil, und die Zeit ist dort besser angelegt ([Vaughn et al. 2016](https://doi.org/10.3758/s13421-016-0606-y), Überblick [2022](https://doi.org/10.1177/09637214221100484); beide nur in Auszügen gelesen). Die Frage deckte einen Fehler auf: In Fächern mit Klausur gingen neue Karten vor. Kamen viele auf einmal dazu, stand eine einmal gewusste Karte im Schnitt erst nach 9 Tagen wieder da, jetzt nach 1 bis 2. Zahlen in `docs/UX-PRUEFUNG.md`.
  - Ein erfolgreicher Abruf ist für die normale Runde unser Kompromiss. Für Begriffe empfehlen [Rawson und Dunlosky 2011](https://doi.org/10.1037/a0023956) in ihren Versuchen drei richtige Abrufe beim ersten Lernen und danach drei verteilte Wiederlerntermine. Der Vorteil zusätzlicher Erfolge am Anfang nahm mit mehr Wiederlernterminen ab. Daraus folgt keine optimale Anzahl für jedes Fach. Nach vier Versuchen endet die Runde für diese Karte auch dann, wenn der Abruf noch nicht gelungen ist.
- Geschwisterkarten (3.6/3.7): Karten aus demselben Satz oder Bild (`noteId?` bzw. Anki-Notiz) verraten sich gegenseitig die Lösung. Eine Session nimmt deshalb zuerst eine Karte je Notiz und hält Geschwister ≥ 5 Karten auseinander, wo möglich; auf einen anderen Tag verschoben wird nichts. Gilt vor der Regel „3 Karten desselben Themas am Stück“.
- Letzte Antwort zurücknehmen (3.6, `src/ui/lastStep.ts`, `undoAnswer`): Pfeil neben ⋯, auch auf dem Abschluss, beliebig viele Schritte innerhalb der Runde, auch für „Karte aussetzen“. Lernstand, Verlauf, Minuten und Fortschritt sind danach wie vorher, die Karte liegt aufgedeckt da. Grund: Ein Vertipper verfälschte sonst den Abstand für Wochen.
- Karte in der Runde bearbeiten (3.4, auf Wunsch, `src/ui/paused.ts`): Speichern, Zurück und Löschen führen in dieselbe Runde zurück, mit Fortschritt, Zeit und offener Antwort. Gelöschte, ausgesetzte oder verschobene Karten fallen aus der Runde. Wer woanders hingeht, beendet sie.

### Runden und klares Ende

- Alle durchgehen (3.7, auf Wunsch): Im Fach steht immer „Alle N durchgehen“ (Session-Art `all`, `buildFullRound`): jede aktive Karte einmal, die unsichersten zuerst, egal ob fällig oder schon sicher. Der Plan schlägt vor, der Nutzer entscheidet. Unterbrechen geht jederzeit; der Rest der Runde bleibt bis zum Ende des Lerntags (`src/ui/round.ts`). Ab 2 Tage vor der Klausur bietet auch die Startseite es an, und das Fach verschwindet dort nicht mehr, nur weil laut Modell alles sitzt.
- Klares Ende und klares Extra (3.4/3.7/5, auf Wunsch, Dez. 2026, `DayGoal`): Startseite und Abschluss zeigen dieselben drei Angaben: „Heute noch 10 Min.“ (auf der Startseite als Überschrift „Noch 10 Min.“), ein Balken, „Etwa 40 Karten, davon 3 neu“. Danach „15 Min. gelernt“ und „Alles Weitere ist extra.“, später „davon 5 extra“. Grund: Der Rest des Tagesziels wurde berechnet, stand aber nirgends; man wusste nicht, wann Schluss ist. Fortschritt zum Ziel zu sehen hilft beim Dranbleiben (Harkin et al. 2016, d = 0,40, meist Gesundheitsziele). Ob mehr oder weniger Zahlen besser motivieren, ist nicht gut belegt; deshalb eine Zahl und ein nächster Schritt.
  - Der Startknopf sieht für die Extra-Runde genauso aus wie sonst, nur das Wort ändert sich: „Extra-Runde starten (3 Min.)“ (auf Wunsch; vorher war er nur umrandet, das wirkte wie abgeraten). Dass der Tagesplan geschafft ist, sagen Überschrift, voller Balken und „Alles Weitere ist extra.“. Auf dem Abschluss bleibt „Fertig für heute“ gefüllt, „Extra-Runde starten“ steht umrandet darunter.
  - Fächer im Wochenrhythmus (auf Wunsch, `weekDecks`, `WeekDots`): Jeder gelernte Tag zeigt die Farben der Fächer, die an ihm dran waren, bei mehreren in Streifen. Darunter „Heute 1 von 2 Fächern“, erst ab der ersten Karte und nur bei mehr als einem Fach. Gezählt werden Fächer, in denen heute etwas ansteht oder schon gelernt wurde, unabhängig von der verbrauchten Lernzeit, damit die zweite Zahl über den Tag gleich bleibt. Ist nur noch eines übrig, steht auf der Startseite sein Name dabei: „Heute 1 von 2 Fächern, offen: Statistik“ (auf Wunsch), auch nach „Heute geschafft.“, denn das meint die empfohlene Lernzeit, nicht alle Fächer. Nur eine Feststellung, keine Aufforderung.
  - Eine Extra-Runde sagt, woraus sie besteht: „6 fällig, 3 neu, 1 vorgezogen“. Nie als Rückstand, nie rot.
  - Geplant sind höchstens die eingestellten Minuten. Bei weniger Stoff endet der Plan früher. „Heute“ vermeidet den Eindruck, Recall hätte die zum Bestehen nötige Zeit berechnet.
  - Die 5 Min. sind eine Gelegenheit zum Aufhören oder Fachwechsel. Für ein festes Pausenintervall gibt es keine ausreichende Grundlage (Studien im UX-Leitfaden). Beim Fachvergleich zählt nur, was beim bisherigen Tempo in die Runde passt. Die zusätzlichen Reservekarten sollen nur bei zügigen Antworten zum Zug kommen.
  - Auf dem Abschluss zählt jede Karte einmal. Alle Antworten kosten Zeit und bleiben im Verlauf, auch bei mehreren Versuchen. Für den Vergleich vor und nach der Runde gelten derselbe Zeitpunkt und dieselben aktiven Karten.
  - Im Fach steht zuerst dieselbe Runde wie auf der Startseite, mit denselben Worten: „Runde starten (5 Min.)“ oder „Extra-Runde starten (3 Min.)“, darunter „Alle N durchgehen (1,5 Std.)“.
  - Die Minuten der nächsten Runde stehen auf dem Startknopf („Runde starten (3 Min.)“) statt als eigene Zeile darüber: eine Angabe weniger, und sie steht dort, wo man entscheidet.

### FSRS

- R mit echter Zeit über `forgetting_curve` statt `get_retrievability` (3.3)
- Eigene FSRS-Parameter (3.1): unter Einstellungen → Erweitert lassen sich in Anki optimierte Parameter (17/19/21 Werte, auf FSRS-6 migriert) übernehmen; ohne sie gelten die Defaults. Grund: auf über 1000 eigenen Wiederholungen angepasst ist genauer als der Durchschnitt.
- Automatisches Nachjustieren (3.1, auf Wunsch): ab 1000 eigenen Bewertungen, höchstens alle 30 Tage und nach ≥ 200 neuen, passt der offizielle FSRS-Optimierer (`@open-spaced-repetition/binding-wasm32-wasip1`, Single-Thread-WASI, läuft ohne Cross-Origin-Isolation) die Parameter still im Hintergrund an – im Worker, frühestens nach 20 s auf einer ruhigen Seite, nie im Sprint; der Optimierer wird nur dann geladen und nicht vorab gecacht. Neue Werte ersetzen die bisherigen (Anki oder Standard) nur, wenn sie das eigene Vergessen besser vorhersagen (niedrigerer Log-Loss). Status unter Einstellungen → Erweitert. Nachgeprüft am 25. Dezember 2026: In den [Ergebnissen der FSRS-Entwickler je Person](https://github.com/open-spaced-repetition/srs-benchmark) sagen angepasste Werte das spätere Vergessen bei 80 % von 9999 Personen besser voraus als die Standardwerte, bei wenig Daten (unter 2000 geprüfte Wiederholungen) bei 63 %. Der mittlere Abstand zwischen erwartet und gewusst sinkt von 5,1 auf 2,3 Punkte.

### Abgleich mit einer Recherche zu Lern-Apps

- Abgleich mit einer Recherche zu Lern-Apps (3/5, auf Wunsch, Dez. 2026; alle 15 Prüfpunkte in `docs/UX-PRUEFUNG.md`):
  - Wechselnde Abfolge (`mixNearby`): Fällige Karten tauschen in Zehnergruppen die Plätze, bei jeder Wiederholung neu. Vorher stand bei 17 bis 45 % der Karten dieselbe davor wie beim letzten Mal; dann verrät die Abfolge die Antwort. Die Priorität bleibt, weil nur innerhalb der Gruppe getauscht wird. Der Start nach einer Pause (3.5) behält seine Reihenfolge.
  - Heute gewusst heißt heute fertig (3.4): Was zuletzt mit „Gewusst“ beantwortet wurde, kommt erst an einem anderen Tag wieder, außer im Endspurt und bei „Alle durchgehen“. Vorher machte der 10-Minuten-Schritt von FSRS aus „Heute geschafft.“ nach zehn Minuten wieder „Runde starten“ mit denselben Karten. „Noch nicht“ kommt weiter am selben Tag.
  - Erklärung nach einem Fehler: Kommt eine Karte in derselben Runde wieder, ist ihre Erklärung beim Aufdecken schon offen. Sonst weiter erst per Tipp (5).
  - Lernbilanz: „Tatsächlich gewusst“ steht neben dem, was FSRS für genau diese Wiederholungen erwartet hat, nicht neben 90 %. Wer oft „Alle durchgehen“ nutzt, sah sonst 97 %, obwohl von den fälligen Karten nur 84 % saßen.
  - Was dabei geprüft und nicht gebaut wurde, steht am Ende dieser Datei.

## Karten erstellen und prüfen

### Wege und Prompts

- „Erstellen“ statt „Import“ (4/5, auf Wunsch, `Create.tsx`): Der Reiter umfasst alle Wege zu neuen Karten und beginnt neutral, ohne vorgewähltes Fach: „Aus Skript oder Folien“ oder „Selbst schreiben“, erst danach das Fach. Vom Fach aus steht es schon fest.
  - Beim Prompt lässt sich das Fach nicht mehr wechseln, es steht in der Adresse (`#/import/<Fach>`) und im Prompt. Grund: Nach einem Wechsel stand noch „Kopiert“ da, in der Zwischenablage lag aber der Prompt des alten Fachs.
  - Jedes Fach hat seinen eigenen Stand (`engram.chat:<Ort>`, einen Tag). Wer den Weg neu öffnet, beginnt bei „Prompt kopieren“; nur nach einem Neustart der App mitten im Austausch und über „Einfügen“ unter „Erstellen“ geht es beim Einfügen weiter. Karten aus einer abgebrochenen Antwort gehen nie verloren.
  - Ausweg: Zurück-Pfeil, nach „Prompt kopieren“ auch „Abbrechen“. Was aufs Prüfen wartet, steht unter „Erstellen“ mit „Prüfen“.
- Prompts mit Material (4, `core/material.ts`): Die Vorlage bleibt unverändert, dahinter steht, was zählt: Lernziele und Klausuren vor Mitschrift vor Folien vor Skript. Sonst gilt jede Fußnote als Lücke. Eigene Hinweise statt Formular (auf Wunsch): Der Prompt endet mit „Meine Hinweise dazu“, dort tippt oder spricht man weiter, und das geht allen Regeln vor.
- Import kennt die vorhandenen Karten (4, auf Wunsch, `knownCards`): Der Prompt enthält alle Fragen des Fachs nach Themen und verlangt nur, was fehlt. So geht die zweite Hälfte einer Vorlesung denselben Weg wie die erste.
- MINT-Fächer bekommen einen Zusatz zur Prompt-Vorlage (Methode erkennen + Lösungsweg); die Vorlage aus 4 selbst bleibt unverändert.
- „Fehlende Karten finden“ und „Karten verbessern“ stehen auch unter „Erstellen“ (4/5), sobald ein Fach Karten hat; vorher waren sie nur im ⋯-Menü eines Fachs zu finden.
- Gemini (Phase 3): `Settings.geminiModel?`; das Modell wird aus der Modell-Liste des eigenen Keys gewählt (neuestes Flash zuerst), Key nur im Header `x-goog-api-key`, nicht in der Sicherung.

### Kartenarten

- Kartentypen (Phase 3): `Card.cardType?: 'basic' | 'method' | 'steps'` und `steps?: string[]` (2). Lösungsweg-Karten verdecken nicht nur den letzten Schritt, sondern nach und nach mehr (Backward Fading: verdeckt = min(n−1, 1 + ⌊Erfolge/2⌋)) – lernpsychologisch besser als ein fixer letzter Schritt.
- Lückentext und Bildverdeckung selbst anlegen (auf Wunsch): „Selbst schreiben“ → Lückentext (Satz tippen, Wörter antippen; je Lücke eine Karte) oder Bild verdecken (Bild wählen, Flächen ziehen; je Fläche eine Karte). Ergebnis sind normale Karten, kein neuer Kartentyp und keine Syntax zum Lernen. Bilder gehen auch in normale Karten (Symbol im Textfeld).
- Karten schreiben und prüfen auf der Karte (4/5, auf Wunsch): „Neue Karte“ und „Prüfen“ zeigen eine Karteikarte mit Reiter (`IndexCard`) statt eines Formulars. Geschrieben wird auf Linien, nicht in Kästen (`inputClass`, gilt überall). Die Reiter sind die Kartenarten: Frage, Lückentext, Bild, bei MINT auch Methode und Lösungsweg. Wichtigkeit, Notiz, Quelle, Thema und Fach sind Zeilen darunter.
  - Kernbegriff per Stift-Symbol markieren (`core/strong.ts`) statt Hinweis auf `**…**`. Die Vorschau erscheint von selbst unter dem Text, aber nur, wenn er mit Formel oder Markierung anders aussieht; der Schalter „Bearbeiten/Vorschau“ entfällt.
  - Import und „Karten verbessern“ ohne nummerierte Schritte: Der Hauptknopf ist immer der nächste Schritt, erst „Prompt kopieren“, danach „Antwort einfügen“ (`useChat`, einen Tag gemerkt, falls Android die App im Chat beendet). Das Fach steht groß oben, zum Ändern antippen.
  - Prüfen: „Übernehmen als Normal / Wichtig / Sehr wichtig“ oder „Verwerfen“, damit klar ist, dass der Tipp übernimmt.

### Prüfen

- Prüfen (4): Karte lässt sich vor dem Übernehmen korrigieren (⋯ → Karte bearbeiten); die Chat-Antwort wird per Tipp aus der Zwischenablage eingefügt, Textfeld nur als Ausweg.
- Prüfen in Blöcken (4): 10 Karten je Block, kein Zurück-Pfeil (Ausweg über ⋯ oder die Zurück-Geste). Danach eigene Runden „N geprüfte Karten lernen“ (auf Wunsch, `core/checking.ts`, `src/ui/checked.ts`):
  - Die Runde enthält genau die heute übernommenen Karten, auch umformulierte, ein Fach und höchstens 20 auf einmal, die zuerst geprüften zuerst. Sie sammeln sich über mehrere Blöcke bis zum Ende des Lerntags; „Nächste 10 prüfen“ ist der Hauptknopf, weil Abstand zwischen Lesen und Abrufen mehr bringt.
  - Wer stattdessen einfach das Fach lernt, bekommt sie automatisch mit (auf Wunsch, `checkedFirst`): im Sprint höchstens zur Hälfte, damit Fälliges nicht wartet, in der Extra-Runde höchstens 8 von 10, damit auch sie mit 1–2 sicheren Karten beginnt (leichte Aufgaben am Anfang oder Ende machen eine schwere Runde attraktiver, Finn & Miele 2016); auch umformulierte, die noch nicht fällig sind. Die Startseite sagt dann „Deine frisch geprüften Karten sind dabei.“ Ausnahmen: Re-Entry und Endspurt behalten ihre Reihenfolge.
  - Karten mit offenem Vorschlag von heute und umformulierte, die heute nach dem Prüfen schon gewusst wurden, pausieren an diesem Lerntag in Sprint, Extra-Runde und „Alle durchgehen“. Am nächsten Tag gilt bei ungeprüften wieder die alte Fassung, damit nichts liegen bleibt. Im Endspurt pausiert nichts.
  - „Gewusst“ zählt bei umformulierten Karten beim ersten Mal nach dem Prüfen nicht für den Abstand (die Antwort wurde gerade gelesen), „Noch nicht“ schon. Im Verlauf steht es als `Rating.Manual`: Lernzeit und Lerntag zählen, Trefferquote und Nachjustieren nicht. In der Oberfläche steht dazu nichts (auf Wunsch): Der Hinweis auf dem Abschluss verwirrte nur.
- Prüfen im Karteikasten (5, auf Wunsch): Warten Karten aufs Prüfen, steht auf der Startseite ein neutraler Reiter „Prüfen“ (`data-tone="paper"`, keine Fachfarbe) direkt hinter dem Fach von heute, statt eines Hinweises. Ist das Tagesziel erreicht, steht er vorn, weil dann nichts mehr hilft als Prüfen; im Endspurt bleibt das Lernen vorn. Ist nichts zu prüfen, gibt es den Reiter nicht; Geprüftes hat keinen eigenen, es gehört zum Fach. Beim Umschalten bleiben dieselben Fächer sichtbar. Im Fach: „N Karten prüfen“ nur für dieses Fach (`#/review/<Fach>`).
  - Beim Prüfen lässt sich jede Entscheidung des Blocks zurücknehmen (Pfeil oben, nach dem Block als Zeile; `undoDecision`). Ein schneller Doppeltipp übernimmt eine Karte nur einmal.
- Wichtigkeit vorschlagen (4, auf Wunsch): Import und „Fehlende Karten finden“ schlagen 1/2/3 mit Beleg aus dem Material vor (`DraftCard.weight?`). Beim Prüfen ist dieser Knopf gefüllt, der Beleg steht darüber; alle drei bleiben ein Tipp.
- Nichts doppelt (4, auf Wunsch, `core/duplicates.ts`): Beim Einfügen fällt weg, was es im Fach schon gibt (gleicher Text bis auf Leerzeichen und Großschreibung). Was noch aufs Prüfen wartet, wird ersetzt, dabei zählt das zuletzt gewählte Fach. „Karten verbessern“ nimmt jede Karte nur einmal und keine, deren Vorschlag noch aufs Prüfen wartet. Bereits doppelte Karten nennt die Fachseite in einer Zeile mit „Entfernen“; die am weitesten gelernte bleibt.

### Themen

- Themen (3.6/4/5, auf Wunsch, `core/topics.ts`): Ein Fach mit mehr als 8 Karten und mindestens zwei Themen zeigt statt der langen Liste Zeilen je Thema: Kartenzahl, „etwa N % abrufbar“ (neue zählen 0), aufgeklappt „Alle N durchgehen“ nur für dieses Thema (`#/sprint/<Fach>/all/<Thema>`, eigener Rundenstand) und die Karten. Reihenfolge wie in der Vorlesung, nicht nach Schwäche. Sprint und Extra-Runde mischen weiter, weil Mischen mehr bringt.
  - In der Zeile steht der Name immer über den Zahlen (`stacked`), damit lange Namen nicht als einzige umbrechen. Gezählt werden wie oben im Fach nur aktive Karten; ausgesetzte stehen in der aufgeklappten Liste hinten.
  - Überthemen, keine Einzelbegriffe. Der Import-Prompt nennt die vorhandenen Themen; andere Schreibweisen, auch Einzahl und Mehrzahl, werden angeglichen (`sameTopic`). Beim Prüfen ist das Thema eine Zeile unter der Karte; ein neues steht dort als „Anwendungsfall, neu“ und lässt sich mit einem Tipp für alle seine Karten auf ein vorhandenes ändern. Deshalb fragt der Import nicht vorher nach „neues oder vorhandenes Thema“.
  - Im Fach: „Thema umbenennen“; der Name eines vorhandenen legt beide zusammen. ⋯ → „Themen aufräumen“ (hieß „Themen zuordnen“) fasst über einen Prompt alle Karten zu höchstens 10 Überthemen zusammen (`enoughTopics`), erst nach Ansehen der neuen Ordnung. Geändert wird nur das Thema. Bei mehr als 15 Themen mit im Schnitt unter 10 Karten, meist aus Anki, steht der Weg dorthin als eine Zeile über der Liste (`tooManyTopics`).

### Vorhandene Karten verbessern

- „Fehlende Karten finden“ (4, auf Wunsch, Fach → ⋯, `core/check.ts`; hieß kurz „Abdeckung prüfen“, das war unklar): Alle Karten und das Material gehen mit fertigem Prompt an ein Sprachmodell. Zurück kommt ein Überblick (Thema, „alles da“/„fehlt zum Teil“/„fehlt ganz“, was laut KI gelesen wurde) und Vorschläge: fehlende Karten (höchstens 30), zwei Karten, die dasselbe fragen (`DraftCard.keeps?`, die weniger gelernte wird ausgesetzt, nicht gelöscht), fachliche Fehler, andere Wichtigkeit. 6.4 gilt: alles einzeln in „Prüfen“.
  - Ausgesetzte, Bild- und noch ungeprüfte Karten gehen mit, sonst meldet das Modell sie als Lücke.
  - Eine neue Wichtigkeit allein lässt die Karte nicht pausieren.
- Karten verbessern (4, auf Wunsch): Fach → ⋯ → „Karten verbessern“ gibt vorhandene Karten mit fertigem Prompt an ein Sprachmodell (Chat oder eigener Gemini-Key) und holt Vorschläge zurück (`core/improve.ts`). Alle Karten auf einmal (höchstens 300), die schwierigsten zuerst, auf Wunsch nur die, die haken; keine Portionen, weil man dabei den Überblick verliert. Bricht eine lange Antwort ab, bleiben die vollständigen Karten liegen, bis der Rest nach „weiter“ eingefügt ist (auch im normalen Import). Karten mit Bild bleiben außen vor, weil das Modell sie nicht sieht.
  - So wenig ändern wie möglich (auf Wunsch, nachdem aus einem Fach doppelt so viele Karten wurden), aber ohne feste Obergrenze. „vergessen“ steht nur bei Karten, die haken (Regel dort); das entscheidet die App, nicht das Modell. Aufgeteilt wird nur, was wirklich Verschiedenes abfragt, in höchstens 3 Teile. Definitionen bleiben wörtlich; ein Verdacht kommt als „(prüfen)“ zurück.
  - Geprüft wird nur, was sich ändert: Der Prompt verlangt nur wirklich bessere Karten, und Vorschläge, die sich bloß in Satzzeichen, Anführungszeichen, Leerzeichen oder Fettung unterscheiden, fallen weg (`worthChecking`). Kein „Alle übernehmen“ wegen 6.4.
  - ⋯ → „Übrige Vorschläge verwerfen“ (auf Wunsch, `discardSuggestions`): verwirft mit Rückfrage alle wartenden Vorschläge zu vorhandenen Karten, im Fach nur die des Fachs. Neue Karten bleiben, ebenso die restlichen Teile einer Karte, von der schon ein Teil übernommen wurde, sonst ginge Inhalt verloren.
  - Welche Karten (auf Wunsch): „Alle N“, „Hakt immer wieder“ oder „Mit ausgesetzten“. Ausgesetzte gehen als „pausiert“ mit; zurück kommt nur, was wichtig ist und keine gelernte Karte abdeckt, sonst wären aufgeteilte Karten wieder doppelt. Übernehmen nimmt so eine Karte wieder ins Lernen auf. Keine Erklärtexte dazu (auf Wunsch).
  - 6.4 gilt: Jeder Vorschlag landet in „Prüfen“, neu oben, bisher darunter, mit Grund. Nichts wird ungesehen überschrieben (`DraftCard.revises?`, `split?`, `why?`).
  - Umformuliert (ein Eintrag je id): Lernstand, Verlauf, Gewicht und eigene Notiz bleiben, weil dasselbe Wissen gefragt ist. Zählt wie eine eigene Bearbeitung (Lapses ab da neu).
  - Aufgeteilt (mehrere Einträge je id): Die Teile sind neue Fragen und starten neu, mit dem Gewicht der alten Karte und als Geschwister. Die alte Karte wird ausgesetzt, nicht gelöscht: Verlauf und Anki-Bezug bleiben.
  - Karten reisen mit den ersten 8 Zeichen ihrer id. So passt die Antwort auch nach einem Neustart der App und auch, wenn sie im normalen Import eingefügt wird.
- Karten, die haken (`slippingCards`, auf Wunsch): nach mindestens 7 Tagen Abstand mindestens 2-mal und bei mindestens jeder fünften solchen Wiederholung vergessen, gezählt aus dem Verlauf seit der letzten Bearbeitung bzw. „Passt so“. Fehler aus der Anfangszeit zählen nicht. Eine leise Zeile auf dem Abschluss-Screen, ein Hinweis im Editor, ein Filter im Fach; nie rot, nie als Zähler auf dem Dashboard.
- Ausgesetzte Karten ansehen (5, auf Wunsch): Filter „Ausgesetzt (N)“ im Fach. Karten, deren Teile gelernt werden (`splitUp` in `core/siblings.ts`), stehen hinten mit „aufgeteilt“, vorn die übrigen: zurückgestellte, zusammengelegte und aus Anki. Aus dem Editor geht es immer dorthin zurück, wo die Karte geöffnet wurde; der Filter bleibt.

### Anki-Import

- Anki-Import (4, auf Wunsch): Erstellen → ⋯ → „Aus Anki übernehmen“ liest `.apkg`/`.colpkg` (neues und altes Format) und den Textexport.
  - Anki-Karten gehen **ohne Prüf-Schritt** direkt in die Fächer: Es sind eigene, schon gelernte Karten, keine KI-Rohkarten (6.4 bleibt für KI-Karten bestehen).
  - Lernstand (S, D, Fälligkeit), Verlauf und Aussetzung wie in Anki; fehlt der FSRS-Zustand, wird der Verlauf mit ts-fsrs nachgerechnet. Tag `Klausurfrage` → Gewicht 3, sonst 1. Oberster Stapel = Fach, Unterstapel bzw. kleine Kopfzeile = Thema.
  - `Card.ankiKey?` (Notiz-GUID#Karte): Ein zweiter Import ergänzt neue Karten und in Anki geänderte Texte; Lernstand und eigene Korrekturen in der App bleiben (`ankiHash?` = Text beim letzten Import). Kam eine Karte zuerst nur als Text, holt das Stapelpaket Lernstand und Bilder nach, solange sie hier noch nicht gelernt wurde.
  - FSRS-Parameter des meistgenutzten Stapelprofils werden übernommen, außer die App hat schon selbst nachjustiert. Ab 1000 Bewertungen wird gleich nachjustiert.
  - Lückentext = Frage mit Lücke, Antwort = nur die Lücke. Bildverdeckung = zwei fertige Bilder; beim Aufdecken wird das Bild an Ort und Stelle ersetzt. Kein neuer Kartentyp.
  - Tabelle `media` (Dexie v2) für Bilder (> 200 KB auf ≤ 1600 px WebP); Version 2 der Sicherung enthält sie, Version 1 bleibt lesbar.
  - Abhängigkeiten: `sql.js` (SQLite lesen), `fflate` (ZIP), `fzstd` (Zstandard im neuen Anki-Format) – nur beim Import geladen, WASM nicht vorab gecacht.
  - Test-Dateien enthalten nur erfundene Inhalte, nie eigene Karten (öffentliches Repo).

## Oberfläche

### Aussehen

- Optik (5): „Karteikasten“ (auf Wunsch eigenständiger, ersetzt „Papier & Tinte“; Vorbild ist der Gegenstand, nicht ein Stil):
  - Jedes Fach ist eine Registerkarte mit Reiter in eigener Kartenfarbe (`Deck.tone?`, sechs Farben in `core/tones.ts`, automatisch vergeben, unter ⋯ → „Name und Farbe“ änderbar). Farbe sagt nur, **welches** Fach, nie wie gut; der Name steht immer dabei.
  - Die einzige Zeichnung sind echte Vergessenskurven (`core/curves.ts`, ts-fsrs): eine Linie pro Karte (höchstens 12, gleichmäßig ausgewählt) vom letzten Lernen (100 %) bis zur Klausur bzw. in 30 Tagen. Alle fächern sich aus einer gemeinsamen Ecke auf, links steht „Zuletzt gelernt“, rechts „Klausur in N Tagen“ (auf Wunsch). Ausprobiert und verworfen: Beginn bei heute (Ursprung fehlt, wirkt abgeschnitten), jede Linie an ihrem eigenen Tag (Gewirr), Punkte an den Enden (unschön). Der Abschluss zeigt vorher (gepunktet) und nachher. Keine Verzierung ohne Bedeutung. Der Maßstab reicht von 100 bis 30 %, nur bei schwächeren Karten tiefer, damit gleiche Höhe in fast jedem Fach dasselbe heißt; erklärt wird „je höher, desto sicherer“, denn eine schwache Karte kann auch flach verlaufen.
  - Startseite: Fächer als gestaffelte Reiter (höchstens zwei hinter dem vordersten, Rest über „Alle Fächer zeigen“); Antippen holt ein Fach nach vorn. Startknopf immer im Bild.
  - Beim Lernen liegt eine Karteikarte mit dem Reiter des Fachs auf der Seite (auf Wunsch, 25. Dezember 2026, `IndexCard`). Vorher war der Sprint leer, also ausgerechnet die Seite, die man am meisten sieht, am wenigsten gestaltet. Fachfarbe tragen Reiter, Kante, Fortschrittslinie und Kernbegriff, nachts auch „Antwort zeigen“.
  - Knöpfe aus Pappe (auf Wunsch, 25. Dezember 2026, `.key` in `index.css`): „nicht präsent genug“ traf zu. Groß genug waren sie (Parhi et al. 2006: ab 9,6 mm kaum weniger Fehler), aber blass, und bei kurzem Tippen war gar keine Reaktion zu sehen. Jetzt haben Hauptaktion und Antworten eine feste Kante, die beim Berühren sofort verschwindet. Die Kante ist eine Fläche ohne Unschärfe, also Material und kein Schatteneffekt. Bewusst ohne Glanz, Ton, Vibration oder Hüpfen: Übertriebene Rückmeldung senkte in einem Versuch mit 1699 Personen das Gefühl, etwas zu können (Kao et al. 2024, ein Spiel). Zur Wahl standen auch „Ruhig“ (nur kräftigere Knöpfe) und „Farbe“ (das Fach füllt den Bildschirm); „Farbe“ ist beim Lernen zu unruhig.
  - Dunkel: dunkle Karten, nur Reiter, Kante, Kurven und Hauptknopf leuchten – keine großen hellen Flächen am Abend.
  - Darstellung Automatisch/Hell/Dunkel wählbar (Standard: dem System folgen). Kontraste aller Kartenfarben per Test geprüft.
- Klare Schriftrollen (5, auf Wunsch, nach CRAP: Kontrast, Wiederholung, Ausrichtung, Nähe): Gabarito (für eine Lernplattform gezeichnet, OFL) nur für Überschriften, Namen und Kennzahlen; Atkinson Hyperlegible Next für alles, was man liest. Beide lokal, offline. Nur diese Rollen: `headline` (40 px, eine pro Screen), `hero` (64 px, nur der Abruf auf dem Abschluss), Frage (22 px, lange 19), `value` (20 px, Namen und Kennzahlen), Fließtext 16 px, Erklärendes 14 px gedämpft; Navigation 13 px. Zwei Textfarben (`ink`, `muted`; `faint` nur für Platzhalter).
- Schrift: nichts unter 13 px; Textfelder wachsen mit dem Inhalt.
- Kontraste: Text ≥ 4,5:1, bedeutungstragende Umrisse (`--line-strong`) ≥ 3:1 in Hell und Dunkel, geprüft per Test.
- Register statt Kästen (5, auf Wunsch): keine umrandeten Kästen als Abschnitte. Einstellungen: oben die Lernzeit auf der Karte, darunter Zeilen (`Row`): links der Name, rechts der aktuelle Wert, Tippen öffnet nur die Bedienung, immer nur eine offen. Der Wert erklärt die Zeile; ein Satz steht nur dort, wo ohne ihn etwas schiefgehen kann (Sicherung, Gemini-Key). Formulare liegen direkt auf der Seite.
- Installierte App im Vollbild (`display: fullscreen`, `viewport-fit=cover`, die Seite hält per `env(safe-area-inset-*)` Abstand zu Kamera-Aussparung und Rändern): keine hellen Systemleisten im Dunkelmodus. Die Leistenfarbe folgt schon beim Start der gewählten Darstellung (`main.tsx`), die feste Farbe im Manifest ist dunkel wie in den anderen eigenen Apps.

### Startseite und Fach

- Die Überschrift nennt die Minuten (5, auf Wunsch, 25. Dezember 2026, `todayTitle`): „Heute 15 Min.“ statt „Heute“. Vorher stand das Wichtigste klein darunter. Auf den Reitern steht, wie viele Minuten davon auf welches Fach entfallen (`byDeck`, zusammen genau die Minuten der Überschrift), beim vordersten nur, wenn sein Knopf weniger nennt. Welche Karten kommen, ändert das nicht. Nach einer Pause bleibt es bei „Heute“ ohne Zahl (3.5).
- „Neues Fach“ ist gestrichelt wie jedes „Neues anlegen“ und nur gefüllt, solange es kein Fach gibt: Es ist selten und war die auffälligste Aktion der Seite.
- Dashboard (5): Auf der Fachkarte ruhig mit Klausur „Am Klausurtag abrufbar: mit Lernen etwa 95 %, ohne 78 %“ (auf Wunsch, `forecastLabel`; vorsichtige Prognose mit 5 Lerntagen pro Woche). Bringt das Lernen weniger als 5 Punkte, steht nur der eine Wert. Ohne Klausur „Sicher gelernt: N Karten“ (Stabilität ≥ 21 Tage und jetzt R ≥ 0,8).
- Klausurdatum (5): nicht mehr im ⋯-Menü, sondern als antippbare Zeile unter dem Fachnamen. Pro Fach einmal gefragt: Datum, „Noch nicht bekannt“ oder „Keine Klausur“ (`Deck.examStatus?: 'unknown' | 'none'`), danach nie wieder von selbst. Auf der Startseite weist höchstens eine ruhige Zeile darauf hin, und nur, wenn dort sonst nichts ansteht.
- Im Fach ist „Klausur“ eine Zeile wie alle anderen, die sich aufklappen lassen (`Row`). Ein Strich unter dem Wochentag markiert heute; vorher sah heute aus wie ein vergangener Tag. „Weiter mit Statistik“ trägt die Farbe von Statistik.
- Ein Zeitpunkt für alle Abruf-Werte (5, auf Wunsch geprüft): Kurven, Abschluss und Themen nennen denselben Tag, die Klausur oder in 30 Tagen (`deckHorizon`), immer mit neuen Karten als 0. Bei den Themen stand vorher der Abruf von heute, und der liegt fast überall bei 90 %, weil Karten genau dann wieder drankommen; schwache Themen waren nicht zu erkennen. „Morgen empfohlen“ auf dem Abschluss rechnet wie „Empfohlen“ auf der Startseite, mit neuen Karten.
- Einstellungen als Zahnrad oben rechts auf „Heute“ statt in der Navigation (5, auf Wunsch): selten gebraucht, nahm aber ein Viertel der Daumenzone ein. Gleicher Platz wie in Klarheit; zurück geht es mit dem Pfeil. Unten bleiben Heute, Fächer, Erstellen.
- Platzierung nach Häufigkeit (5, auf Wunsch): „Aus Anki übernehmen“ (ein- bis zweimal überhaupt) steht im ⋯-Menü von „Erstellen“ und nur als sichtbare Zeile, solange die App leer ist; die Anleitung ist nach dem ersten Anki-Import zugeklappt. Einstellungen: Sicherung als erste Zeile nach der Lernzeit, Speicher-Status darin, „Sicherung laden“ nur als Text-Button. Tabelle in `docs/UX-LEITFADEN.md` §6.

### Runde und Abschluss

- Fortschrittslinie im Sprint (5): sitzt in der Kopfzeile neben ⋯ (nicht am Bildschirmrand) und bewegt sich nur mit einer Antwort, nie von selbst – Zeitdruck stört das Abrufen. Sie zeigt genau, was geschafft ist (auf Wunsch, `roundProgress`): Karten bisher von allen, die noch kommen, wiederkehrende eingerechnet; bei Runden nach Minuten zählt die verbrauchte Lernzeit, wenn sie weiter ist. Keine Schätzung, kein geschönter Start. „Alle durchgehen“ beginnt nach einer Pause nicht bei 0; nicht gewusste Karten zählen dann wieder als offen, wie in „noch N“.
- Vorzeitig beendet (5, auf Wunsch, 25. Dezember 2026, `doneTitle`, `restOfRound`): Dann steht „Runde beendet.“ da, denn „geschafft“ stimmte nicht. „Weiter (N Min.)“ holt den Rest derselben Runde zurück, mit Fortschritt, Zeit und offenen „Noch nicht“-Karten. Vorher begann eine neue Runde. Der Rest gilt für den Lerntag und nur, solange die App offen ist; danach plant Recall neu. Fortschritt beim Abbrechen zu löschen ist verworfen (Tabelle unten).
- Tippen in der Runde (5, 25. Dezember 2026): Wer „Antwort zeigen“ vor den 1,5 s tippt, musste noch einmal tippen. Jetzt wird der Tipp gemerkt, die Zeit zum Nachdenken bleibt. Dafür bewerten Tipps in den ersten 0,4 s nach dem Aufdecken nicht, weil die Antworten dort liegen, wo eben noch „Antwort zeigen“ war. Eine lange Antwort rückt so weit ins Bild wie nötig.
- Abschluss (5, auf Wunsch): Die Fachkarte gleitet herein, die Kurven steigen in 0,9 s von vorher auf nachher, der Prozentwert zählt mit und steht groß da, wenn er nicht gesunken ist. Länger als 250 ms, weil es einmal am Ende der Session den eigenen Fortschritt zeigt; keine Deko (6.6). Seitenwechsel blenden in 160 ms über. `prefers-reduced-motion` schaltet alles ab.
- Quelle (5): Beim Lernen ausgeblendet (nur „Erklärung ›“, falls vorhanden); in Prüfen und im Editor bleibt sie sichtbar.
- Tastatur (5): Solange ein Textfeld aktiv ist, verschwindet die Navigation und die Aktionsleiste rutscht ans Inhaltsende – nichts verdeckt, was man tippt.
- Kartenwechsel (5, 25. Dezember 2026, `leaving`): Die beantwortete Karte geht in 0,24 s vom Stapel, „Gewusst“ nach oben weg, „Noch nicht“ nach unten zurück, weil sie wiederkommt. Die nächste liegt schon darunter und lässt sich sofort lesen. Das ist die einzige Bewegung im Sprint und sagt, was mit der Karte geschieht, also keine Deko (6.6). Sie läuft erst, wenn die Antwort gespeichert ist.
- Bildschirm bleibt im Sprint an (Wake Lock) (5)
- Kein Stichwort-Feld vor dem Aufdecken (5, auf Wunsch): ungenutzt und auf dem Handy mühsam; verdeckter Abruf (innerlich festlegen) wirkt fürs Behalten so gut wie geschriebener (Smith, Roediger & Karpicke 2013). Die 1,5-s-Verzögerung von „Antwort zeigen“ bleibt.

### Dranbleiben

- Aus dem UX-Leitfaden umgesetzt (Dez. 2026, auf Wunsch):
  - Wenn-dann-Plan: `Settings.studyCue?`, `studyCueAsked?`; einmalige Frage nach der ersten Session, danach eine ruhige Zeile „In der Bahn: eine Runde“ auf der Startseite; änderbar in den Einstellungen.
  - Wochenrhythmus (5) zählt die Kalenderwoche Mo–So (Lerntage ab 4:00) statt der letzten 7 Tage – jeder Montag ist ein Neustart (Fresh Start), innerhalb der Woche Zielgradient. Kommende Tage blass, nie „verpasst“.
  - Lernbilanz unter Einstellungen → Erweitert: Trefferquote gegenüber der mittleren FSRS-Erwartung für dieselben Abrufe (ab 30 Wiederholungen an späteren Lerntagen, Wechsel um 4 Uhr), Lerntage/Woche, Minuten/Lerntag, Anteil hakender Karten. Keine Punkte, kein Ranking.
  - Rückkehr: Abschluss nach Re-Entry „Schön, dass du wieder da bist.“
  - Keine tägliche Erinnerung: ohne Server nicht zu einer festen Zeit zuverlässig; der Wenn-dann-Plan ersetzt sie.
  - Kein „Vorab raten“ (Material kommt erst nach der Vorlesung) und keine Pause nach überraschenden Fehlern („Noch nicht“ fällt erst nach dem Lesen der Antwort) – ausprobiert und auf Wunsch wieder entfernt.

## Texte und Wörter

- Wörter statt Zeichen (5, auf Wunsch): in der Oberfläche kein „·“, „≈“, „→“ oder „✓“, sondern Komma, „etwa“, „vorher 71 %“. Auch kein Gedankenstrich als Füllung: Komma oder neuer Satz (gilt auch für die Texte aus 3.5 und 3.7).
- Einheitliche Wörter in allen eigenen Apps (auf Wunsch): „Sicherung“ statt „Backup“ (speichern, laden), „Darstellung“ mit Automatisch/Hell/Dunkel. Fehler nennen, was zu tun ist; technische Einzelheiten nur in der Konsole.
- Textprüfung (5, auf Wunsch, Dez. 2026): Kein Satz ohne Information („Gut gemacht“, „Bereit für heute?“, „Kurz durchatmen“ sind weg), Begriffe sagen, was gemeint ist („Wann du lernst“ statt „Lernmoment“).
  - Der Abruf am Klausurtag nennt auf dem Abschluss „ohne weiteres Lernen“, weil die Startseite denselben Tag mit Weiterlernen zeigt und beide Zahlen sich sonst widersprechen.
  - Im Fach führt ein Knopf „Karten erstellen“ zu beiden Wegen. Gefüllt ist er nur in einem leeren Fach, sonst ist „Alle durchgehen“ die Hauptaktion.
  - Nur noch ein Knopf für die Sicherung: Am Handy führten beide zum selben Download.
  - Gleiches heißt gleich: In der Oberfläche immer „Runde“ (starten, beenden, geschafft), nie „Sprint“ oder „Block“; diese Wörter stehen nur noch hier und im Code. „Frage“ und „Antwort“, nicht „Lösung“ (nur „Lösungsweg“). Das Feld `explanation` heißt überall „Erklärung“, nicht „Notiz“. „Hakt immer wieder“ auch als Filter, „Klausur“ statt „Test“, „Sicherung speichern“ an jeder Stelle.
- Nichts ändert sich still (gilt für alle eigenen Apps, auf Wunsch): Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf oder in der Rückmeldung.

## Daten, Updates, Technik

- Datenmodell-Ergänzungen: `topic`, `durationMs`, `lastBackupAt`, Tabelle `drafts` (2)
- Verlässlichkeit (3/7, auf Wunsch, Dez. 2026, `src/db/__tests__/reliable.test.ts`): geprüft mit einem simulierten Lerner über Monate, der den echten Plan und die echte Datenbank benutzt.
  - Fällig ist ein Lerntag, keine Uhrzeit (`isDue`): Was abends gelernt wurde, ist am fälligen Tag schon morgens dran. Vorher kamen kurze Abstände im Schnitt einen halben bis ganzen Tag zu spät, wenn die Lernzeit wechselte. Schritte von Minuten behalten ihre Uhrzeit.
  - Kommt die App zurück auf den Bildschirm, rechnen Startseite und Fach neu (`useReturns`); sonst stand morgens noch „Heute geschafft“ von gestern.
  - Jede Antwort gilt erst als gespeichert, wenn sie auf dem Speicher liegt (`chromeTransactionDurability: 'strict'`). Scheitert das Schreiben, sagt es jede Seite gleich (`Failed`), und die Karte bleibt stehen.
  - Sicherung in der eigenen Nextcloud (7, auf Wunsch): Klarheits eingebettete Seite `sichern.html` liest die Datenbank, sendet und prüft; so bleibt das Passwort dort, und Recall spricht mit keinem Server. Nur in eine Richtung, damit nie ein alter Stand einen neueren ersetzt. Gelesen wird in einem Worker: Mit 12.000 Antworten stockte die Oberfläche sonst bei fünffach gebremstem Prozessor 0,4 s bei jedem Öffnen. Über 3 MB höchstens einmal am Tag. Der Gemini-Key bleibt draußen.
  - Eine Sicherung wird beim Erstellen einmal zurückgelesen; ließe sie sich nicht laden, gilt sie nicht als gespeichert.
  - Der Verlauf zieht mit, wenn eine Karte das Fach wechselt. War die Handyuhr einmal voraus, blockiert das keine Karte.
  - Die Klausurprognose zieht für heute die bereits gelernte Zeit vom gerade gewählten Ziel ab. Sie berücksichtigt das geschätzte Antworttempo und erneute Versuche. Antworten ab dem angenommenen Klausurzeitpunkt oder dem nächsten Lerntag zählen im jeweiligen Durchlauf nicht mehr.
  - In den Einstellungen wird dieselbe Rechnung je Fach mit 5 Minuten mehr pro Lerntag bis höchstens 60 Minuten verglichen. Ab 5 Prozentpunkten Unterschied der gerundeten Werte erscheint eine Zeile. Die Schwelle begrenzt die Anzeige und ist kein statistischer Signifikanztest. Der Vergleich verstellt das Ziel nie. Beide Rechnungen laufen lokal im Hintergrund und werden bei einer neuen Auswahl abgebrochen.
  - Grenzen der Schätzung: Zukünftige Zeit wird mit 5/7 je Tag angesetzt, aufgeteilt nach Anteil aktiver Karten. Tatsächlich entscheidet der mögliche Abrufgewinn über die nächste Runde. Das Modell nimmt das bisherige Tempo über alle Fächer, drei feste Zufallsfolgen und 8 Uhr am Klausurtag an. Danach bleibt am selben Tag ein gleitender Horizont von einer Stunde. Die Werte beschreiben den gewichteten Kartenabruf, keine Bestehenswahrscheinlichkeit.
- Updates (1): Eine neue Version wartet (`registerType: 'prompt'`, `src/ui/updates.ts`) und übernimmt nur im Hintergrund auf einer ruhigen Seite oder beim nächsten Start, nie im Sprint. Alle Screens werden gleich nach dem Start geladen (`screens.ts`); `SafetyNet` zeigt bei Fehlern einen Ausweg statt einer leeren Seite.

## Geprüft und verworfen

Mit der echten Planungslogik simuliert oder an Studien geprüft. Nicht wieder vorschlagen, außer es gibt neue Belege.

| Vorschlag | Ergebnis |
|---|---|
| Eigene FSRS-Werte je Fach | Im srs-benchmark (gemessen mit FSRS-7) kein Gewinn: Log-Loss 0,3401 mit und ohne eigene Werte je Voreinstellung, je Stapel sogar schlechter (0,3489) |
| FSRS-7 | Log-Loss 0,3401 statt 0,3460; dafür neue Hauptversion von ts-fsrs und Umstellung aller Lernstände. Erst, wenn es ausgereift ist |
| Andere Reihenfolge bei Rückstand (noch rettbare Karten zuerst) | höchstens 0,7 Punkte Unterschied in 10 Szenarien, auch nach 90 Tagen Pause mit 1000 Karten. Ohne Klausur kommen neue Karten ohnehin erst nach den fälligen in den Plan |
| Streuung der Termine | kein Gewinn (93,7 ohne, 93,5 % mit); das Zeitbudget glättet schon |
| Höheres Ziel vor Klausuren, mehrere Erfolge nach einem Fehler | Keine automatische Erhöhung aus einer Simulation. Zusätzliche Erfolge am selben Tag haben je nach späteren Wiederholungen unterschiedlichen Nutzen (Rawson und Dunlosky 2011) |
| „Sicher/Unsicher“ vor dem Aufdecken | Dass sicher geglaubte Fehler besser korrigiert werden, liegt vor allem am Vorwissen (Sitzman et al. 2014). Dass die Abfrage selbst hilft, ist nicht belegt; sie kostet einen Tipp bei jeder Karte |
| Antwort eintippen, Reaktionszeit auswerten | am Handy mühsam; das Stichwort-Feld wurde deshalb schon entfernt |
| Einführung „Anstrengung ist gut“, Wochenend-Einstellung, Punkte, Ranglisten | Texte ohne Handlung; 5 von 7 Tagen deckt freie Tage ab; Verbote 6.3 |
| Feste Tagesgrenze für neue Karten vor Klausuren, fester Wechsel zwischen den Fächern | simuliert, bringt keinen Abruf |
| Höchstens die Hälfte einer Runde neu | Am 25. Dezember 2026 eingebaut und nach einem Einwand des Nutzers wieder entfernt. Die Empfehlung beruhte auf einer Simulation, in der alle Karten am ersten Tag da waren. Kommen sie in Schüben über „Prüfen“, ändert die Regel an schweren Runden fast nichts, frisch geprüfte Karten warten aber länger. Der Anteil „Noch nicht“ bleibt im Schnitt gleich, er verteilt sich nur anders. Zahlen in `docs/UX-PRUEFUNG.md` |
| Vor Klausuren erst alles Fällige, dann Neues (wie in Anki) | Kein messbar besserer Abruf, und bei wenig Zeit kommen gut 2 % der Karten bis zur Klausur gar nicht dran. Übernommen ist nur, dass Karten in der Lernphase vorgehen. Anki kennt kein Klausurdatum und rechnet damit, dass man täglich alles Fällige schafft |
| Fortschritt löschen, wenn man eine Runde abbricht | Sperren wirken stärker als Hinweise, machen aber mehr Frust und Druck (Kim et al. 2019, 36 Personen, 4 Wochen). Recall würde außerdem vergessen, was man wirklich gewusst hat, und falsch planen |
| Fächer in einer Runde mischen | Verschiedene Themen zu mischen brachte nichts (Hausman & Kornell 2014), ähnlicher Stoff innerhalb eines Fachs schon eher (Brunmair & Richter 2019) |
| Nach dem Nachjustieren alle Karten mit den neuen Werten umrechnen (wie Anki) | Geprüft am 25. Dezember 2026: Recall lässt Stabilität und Schwierigkeit stehen, neue Werte wirken ab der nächsten Antwort. Simuliert mit dem echten Optimierer und 320 Lernenden, deren Vergessen den Werten echter Personen folgt, 38 Tage bis zur Klausur: Umrechnen macht die Schätzung je Karte genauer (Fehler 5,4 statt 7,8 Punkte), am Klausurtag sitzt aber nicht mehr (−0,4 ± 0,2 Punkte bei 7 % weniger Antworten; bei Leuten, die weniger wissen als erwartet, +0,1 ± 0,5). Dafür müsste man jeden Lernstand überschreiben, auch bei Karten aus Anki |
| Eine Karte zweimal am Tag „Gewusst“ verlangen | der Vorsprung ist nach drei weiteren Lerntagen weg (Rawson et al. 2018). Simuliert bei gleicher Lernzeit kein Vorteil, bei wenig Zeit bis 1,6 Punkte weniger Abruf |
| Stichwort-Feld vor dem Aufdecken | ungenutzt und mühsam, innerlich festlegen wirkt genauso gut |
| Vorab raten | das Material kommt erst nach der Vorlesung in die App |
| Pause nach überraschenden Fehlern | „Noch nicht“ fällt erst, wenn die Antwort schon gelesen ist, der Halt kostete nur einen Tipp |
| Tägliche Erinnerung | eine PWA ohne Server kann sie nicht zu einer festen Zeit auslösen; der Wenn-dann-Plan ersetzt sie |
| Hinweis auf dem Abschluss zu umformulierten Karten | verwirrte nur |
| Kurven ab heute, jede an ihrem eigenen Tag oder mit Punkten an den Enden | wirkte abgeschnitten, als Gewirr oder unschön |
| Fachwechsel beim Prompt | „Kopiert“ stand noch da, in der Zwischenablage lag aber der Prompt des alten Fachs |
| APK statt PWA | die App würde leer starten, Updates und die Nextcloud-Sicherung gingen nicht mehr von selbst |
