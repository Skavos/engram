# Entscheidungen

Stand: 2. Januar 2027, geprüft mit AnkiDroid 2.25.3 (Anki-Kern 26.05).

## 1. Welcher Weg
Gesucht: Anki bleibt zuständig für Planung, Daten und Abgleich, nur die Bedienung wird schöner.

| Weg | Verlass | Pflege | Bedienung | Aufwand | Urteil |
|---|---|---|---|---|---|
| **Eigene native App über AnkiDroids Schnittstelle** | hoch, Ankis Kern rechnet | gering, eine kleine Anbindung | frei gestaltbar | mittel | **empfohlen** |
| Weboberfläche in einer nativen Hülle | gleich hoch | zwei Welten | Übergänge und Gesten schwerer | mittel | nur die Karte selbst ist eine Webseite, das muss sie sein |
| AnkiDroid umbauen | hoch | sehr hoch, jede neue Fassung nachziehen | frei | hoch | nein, dazu die Frage nach AnkiWeb |
| Eigene App mit Ankis Kern | hoch | hoch | frei | hoch | nein, kein Abgleich mit AnkiWeb |
| Recall weiterführen | eigene Planung, daran hat das Vertrauen gefehlt | hoch | gut | mittel | nein |
| Recall als Webseite an AnkiDroid anbinden | geht nicht | | | | Webseiten erreichen die Schnittstelle nicht |
| Nur AnkiDroid mit eigenem Kartenaussehen | am höchsten | fast keine | Stapelliste und Abläufe bleiben | sehr gering | ehrliche kleine Lösung, falls sich die App im Alltag nicht lohnt |

**AnkiWeb:** Nach den Bedingungen, soweit über Suchergebnisse lesbar (die Seite selbst war nicht erreichbar), dürfen nur Anki, AnkiMobile, AnkiDroid und AnkiUniversal abgleichen. Darum gleicht weiter AnkiDroid ab.

**Abbruchpunkt:** Greift der Nutzer nach zwei Wochen mit der fertigen App von selbst wieder zu AnkiDroid, wird nicht weitergebaut.

## 2. Was AnkiDroid kann und was nicht
Nachgelesen im Quelltext (`CardContentProvider.kt`) und ausprobiert.
- **Geht:** Stapel mit Zahlen, nächste Karten in Ankis Reihenfolge, Vorder- und Rückseite, Antwort mit Dauer, bis morgen zurückstellen, aussetzen, Felder und Markierungen ändern, Suchen mit Ankis Suchsprache.
- **Falle 1:** Verwirft Ankis Kern eine Antwort, meldet die Schnittstelle trotzdem Erfolg. Gegenmittel: nachlesen, ob die Karte genau eine Wiederholung mehr hat (`AnswerDesk`), sonst Reihe neu bilden und einmal wiederholen.
- **Falle 2:** Angenommen wird nur die vorderste Karte. Deshalb hält `StudySession` die gezeigte Karte mit Ankis Reihe in Schritt.
- **Falle 3:** Eine Abfrage mit `deckID` wechselt heimlich den Stapel hin und zurück. Darum einmal wählen, dann ohne Nummer fragen.
- **Kein Zurücknehmen:** siehe `AGENTS.md`. Ist die nächste Antwort offen, ist die vorige endgültig.
- **Schnelles Tippen:** Ändert sich die Karte, während man tippt, gilt die Antwort nicht. Sie gehört immer zu genau der Karte, die zu sehen war.
- **Kein Aussetzen rückgängig:** Auch das muss deshalb bis zur nächsten Antwort warten.
- **Bilder und Töne** gibt die Schnittstelle nicht heraus. AnkiDroid von F-Droid oder GitHub legt sie in den Ordner `AnkiDroid`, den man einmal zum Lesen freigeben kann. Die Fassung aus dem Play Store hält sie verschlossen. Ein Vorschlag zum Mitliefern liegt bei AnkiDroid (Pull Request 23928), noch ohne Prüfung.
- **Abgleich** kann die App nicht selbst starten, nur AnkiDroid dafür öffnen.
- **Wissensstand:** Wie viele Karten man gerade weiß, ergibt sich aus Suchen nach `prop:r`. Im Test 10,5 statt 10,74 von 12 Karten. Nur die Nummern abfragen, sonst baut AnkiDroid jede Karte auf und es dauert.

## 3. Was geprüft ist
- Ankis Kern am Rechner: Die zweite Karte der Reihe war in 1637 von 1637 Fällen die nächste.
- Echtes AnkiDroid auf emuliertem Handy, erfundene Sammlung: 57 Antworten über drei Stapel mit Neuem, Wiederholungen, Lernschritten, Vergessenem, Tagesgrenzen und Geschwistern, dazu zurückgenommene Antworten. Reihenfolge, Lernstand aller 39 Karten und Verlauf sind gleich wie in Ankis Bibliothek. Nur die Antwortzeit ist bis 0,1 Sekunden länger, weil AnkiDroid seine Rechenzeit mitzählt.
- Verschluckte Antwort wird bemerkt und nachgeholt, nach einem Abbruch geht keine verloren, keine zählt doppelt.
- 300 zufällige Abläufe mit Zurücknehmen und Neustart (ohne Gerät).
- Kartenseite in Chromium: Bild, Ton, verdecktes Bild, Eintippen, eigene Vorlage mit Skript, Formeln, Lückentext, hell und dunkel.
- Ganzer Ablauf der Oberfläche „Stapel“ auf emuliertem Android 16 mit echter Grafik (GitHub), mit dem Bau, der aufs Handy kommt: Erlaubnis, Ordner für Bilder freigeben, Fach nach vorn ziehen, sechs Kartentypen, Zurücknehmen, Bearbeiten, Abbruch mitten im Lernen, dunkel, doppelte Schriftgröße, alles bis zum Ende. Dort noch einmal 55 Antworten ohne Abweichung, keine Abstürze.
- AnkiDroid so installiert, als käme es aus dem Play Store: Lernen geht, statt des Bildes steht „Bild in AnkiDroid ansehen“ und öffnet dort die Karte.
- **Nicht geprüft:** das echte Handy, eine große echte Sammlung, Abgleich mit AnkiWeb, kommende Fassungen von AnkiDroid.

## 4. Bedienung
Vom Nutzer entschieden: **Stapel**, **zwei Antworten**, und **ein einziger Knopf für alles** („man muss sich nicht entscheiden, welches Fach man nimmt“).
- **Auf dem Knopf steht „24 Karten lernen“**, nicht „Starten“: Dem Nutzer kam „Starten“ nicht durchsichtig genug vor. Apple verlangt höchstens ein bis zwei hervorgehobene Knöpfe je Seite und dass jeder klar sagt, was er tut ([Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)), und will, dass man Abläufe leicht verlassen kann ([Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles)). RemNote macht es genauso: ein Knopf „Practice X Cards“ über alle Themen ([Hilfe](https://help.remnote.com/en/articles/7925835-the-flashcard-home), nur als Suchauszug gelesen). Duolingo ging weiter und nahm die Wahl ganz weg, dafür gab es Kritik. Darum bleiben die Fächer sichtbar und lassen sich nach vorn ziehen.
- **Ein Ablauf:** Die Fächer kommen nacheinander, in der Reihenfolge von AnkiDroid. Wer ein Fach zuerst will, zieht es mit einem Tipp nach vorn. Innerhalb eines Fachs entscheidet allein AnkiDroid. Fächer sind nur die obersten Stapel, Unterstapel gehören dazu.
- **Nur Nochmal und Gut**, kein Schalter für vier Antworten. Mit FSRS reichen zwei, Anki rechnet damit genauso.
- **Übergang zwischen zwei Fächern:** Beendet die letzte Antwort den Tag der Karte sicher (`endsDayOf`), liegt schon das nächste Fach da und die Antwort bleibt zurücknehmbar. Sonst geht sie sofort an AnkiDroid, denn nur das weiß, ob die Karte noch einmal kommt.
- **Zurücknehmen neben „Antwort zeigen“:** dort liegt der Daumen, wenn man den Fehler merkt, und genau so lange geht es auch. Nach der letzten Karte liegt es an derselben Stelle.
- **Ein doppelter Tipp tut nichts:** Die Knöpfe liegen am selben Platz. 0,35 Sekunden nach dem Aufdecken wird nicht bewertet und nach einer neuen Karte nicht aufgedeckt.
- **Jede Antwort bewegt die Karte gleich.** Sonst belohnt die App „Gut“ statt ehrlicher Antworten.
- **Beim Lernen nur eine Linie**, geteilt nach Fächern, keine Zahlen, keine Abstände auf den Knöpfen (in Recall so gewünscht).
- **Zeit** erst ab 20 eigenen Antworten, gerechnet mit dem eigenen Tempo, höchstens 90 Sekunden je Karte.
- **Wartende Lernkarten:** Ist ein Lernschritt länger als 20 Minuten, zeigt Anki nichts mehr an, obwohl die Karte heute noch kommt. Die App sagt dann „kommt nachher noch einmal“.
- **Wissen als Feld aus Punkten:** ein Punkt je Karte, blass heißt fast vergessen. Zeigt echte Werte aus FSRS, keine Serien, keine Punktejagd. Steht am Ende des Tages und auf der Seite „Wissen“.
- **Aussehen der Karten:** Wer Ankis Standardaussehen nie geändert hat, bekommt die Schrift der App, und die Frage bleibt beim Aufdecken stehen (`CardText.isPlain`). Jede eigene Änderung an der Vorlage lässt die Karte genau so, wie sie in Anki ist.
- **Bearbeiten** schreibt nur geänderte Felder und liest nach. Angefangenes bleibt, auch wenn man das Fenster schließt.
- **Später vielleicht:** Klausurdatum, höchstens als ein Satz, wie viel bis dahin ohne Lernen übrig bliebe. Ändert nie die Planung.

## 5. Entwürfe (`entwurf/index.html`)
Liste (wie Erinnerungen), Seite (wie Bücher) und Stapel (wie Wallet). Gewählt ist Stapel, mit dem einen Startknopf aus Liste. Ab etwa acht offenen Fächern wird es eng, dann rücken sie zusammen und rollen.

## 6. AnkiDroid aus dem Play Store
Der Nutzer hat diese Fassung. Lernen geht damit ganz, nur **Bilder und Töne** nicht: Dort steht „Bild in AnkiDroid ansehen“ und öffnet die Karte in der Kartenübersicht.
- **Entschieden:** Seine Karten haben Bilder, er wechselt einmal zur Fassung von F-Droid. Schritte und Gründe stehen in `WECHSEL.md`, nachgespielt mit `tools/wechsel.sh`. Nicht GitHub: Laut Anki-Forum hat der Play Store diese Fassung schon überschrieben, die von F-Droid hat eine andere Unterschrift.
- **Verworfen:** Bilder immer wieder aus einer ausgegebenen Datei einlesen. Das wäre Handarbeit nach jeder neuen Karte.

## 7. Offen
- Haben die Karten Bilder oder Töne (entscheidet über den Wechsel aus Abschnitt 6)
- Name, eigenes Repository
