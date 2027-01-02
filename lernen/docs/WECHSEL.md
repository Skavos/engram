# Umzug: AnkiDroid aus dem Play Store zu AnkiDroid von F-Droid

Nötig, damit die App Bilder und Töne zeigen kann. Es ist dasselbe AnkiDroid vom selben Team. Dauert etwa so lange, wie deine Bilder zum Hoch- und Herunterladen brauchen. Am besten im WLAN.

## 1. Alles hochladen
1. AnkiDroid öffnen und abgleichen (das Symbol oben).
2. Oben im Handy steht, solange Bilder laufen, „Synchronisiere Medien“. Warten, bis die Meldung weg ist.
3. Noch einmal abgleichen. Steht „Sammlung synchronisiert“ ohne Fehler da, ist alles oben.

In den Einstellungen unter „Synchronisieren“ muss „Mediadaten synchronisieren“ auf „Immer“ stehen, sonst bleiben die Bilder auf dem Handy.

## 2. Sicherung als Datei
1. In AnkiDroid oben rechts auf das Menü, dann „Exportieren“.
2. Die ganze Sammlung wählen (Anki-Sammlungspaket, .colpkg) und „Einschließlich Medien“ einschalten.
3. „Speichern unter“, Ordner „Downloads“.
4. In „Eigene Dateien“ nachsehen, ob die Datei da ist.

**Ohne diese Datei nicht weitermachen.** Beim Löschen verschwinden die Karten vom Handy.

## 3. Löschen und neu installieren
1. AnkiDroid deinstallieren. Fragt das Handy, ob App-Daten behalten werden sollen: **nicht** behalten, sonst lässt sich die neue Fassung nicht installieren.
2. Auf f-droid.org die App „F-Droid“ laden und installieren.
3. Darin nach „AnkiDroid“ suchen und installieren.

## 4. Wieder herunterladen
1. AnkiDroid öffnen, „Mit AnkiWeb synchronisieren“.
2. „Zugriff auf alle Dateien“ einschalten, zurück, „Weiter“. Daran hängt, dass die Bilder später sichtbar sind.
3. Mit dem AnkiWeb-Konto anmelden. Die Karten kommen von selbst, danach die Bilder.
4. Fragt AnkiDroid, welche Sammlung du behalten willst: **AnkiWeb**, nie „AnkiDroid“. Auf dem Handy ist sie ja noch leer.
5. Stimmen Stapel und Zahlen, zeigt eine Karte ihr Bild? Dann ist der Umzug fertig.

Die eigenen Einstellungen von AnkiDroid (Aussehen, Gesten) musst du neu setzen. Karten, Lernstand, Verlauf und die Optionen der Stapel kommen von AnkiWeb.

## 5. Unsere App
1. „Lernen“ installieren oder öffnen, „Zugriff erlauben“.
2. Oben rechts auf die Einstellungen, „Bilder und Töne“, „Diesen Ordner verwenden“, „Zulassen“.
3. Weiter mit `HANDYTEST.md`, ab Schritt 2.

## Wenn etwas schiefgeht
Nichts auf AnkiWeb überschreiben. In AnkiDroid über das Menü „Importieren“ die Datei aus Schritt 2 wählen, dann ist alles wieder da.

## Warum F-Droid und nicht GitHub
Das AnkiDroid-Team empfiehlt für den Wechsel F-Droid. Im Anki-Forum berichtet jemand, dass der Play Store die Fassung von GitHub überschrieben hat und die Sammlung danach nicht mehr erreichbar war. Die von F-Droid hat eine andere Unterschrift, das kann damit nicht passieren.

## Was nachgespielt ist
`tools/wechsel.sh` am emulierten Android 16: alte Fassung löschen, Fassung von F-Droid installieren, Zugriff auf alle Dateien, in unserer App Zugriff und Bilder freigeben, Bild erscheint. Nicht nachgespielt: das Anmelden und Herunterladen bei AnkiWeb, Samsungs eigene Fenster, die Datei aus Schritt 2 zurückholen.
