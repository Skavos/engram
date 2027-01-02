#!/usr/bin/env bash
# Prüft die gebaute App auf einem laufenden Emulator gegen das echte AnkiDroid.
# Braucht /tmp/start (testsammlung.py), /tmp/ankidroid.apk, /tmp/uhr.so und /tmp/anki.
# Löscht die Sammlung auf dem Gerät: nur für Emulatoren, nie für ein echtes Handy.
set -u
case "$(adb shell getprop ro.kernel.qemu)$(adb shell getprop ro.boot.qemu)" in *1*) ;; *) echo "Kein Emulator, Abbruch."; exit 1;; esac

APP=io.github.skavos.lernen; ANKI=com.ichi2.anki; OUT=/tmp/bilder; BAD=0; LERNEN="[0-9]+ Karten? lernen"
mkdir -p $OUT
bad() { echo "::error::$*"; BAD=1; }
fresh() {
  adb shell am force-stop $APP; adb shell am force-stop $ANKI
  adb shell rm -rf /sdcard/AnkiDroid; adb shell mkdir -p /sdcard/AnkiDroid
  adb push /tmp/start/. /sdcard/AnkiDroid/ >/dev/null
  adb shell am start -W -n $ANKI/.IntentHandler >/dev/null; sleep 6
}
tests() {
  adb shell am instrument -w -e class "$1" $APP.test/androidx.test.runner.AndroidJUnitRunner | tee /tmp/lauf.txt
  grep -q "^OK (" /tmp/lauf.txt || bad "Test fehlgeschlagen: $1"
}
shot() {
  sleep "${2:-1}"
  adb exec-out screencap -p > $OUT/$1.png
  convert $OUT/$1.png -resize 360x -quality 72 $OUT/$1.jpg
  echo "===SHOT $1==="; base64 -w 120 $OUT/$1.jpg; echo "===END==="
}
place() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb shell cat /sdcard/ui.xml | tr '>' '\n' | grep -iE "(text|content-desc)=\"$1" | tail -1 | grep -o 'bounds="[^"]*"' | grep -oE '[0-9]+' | tr '\n' ' '
}
tap() {
  local b=""
  for _ in 1 2 3 4 5 6 7 8; do b=$(place "$1"); [ -n "$b" ] && break; sleep 1; done
  [ -z "$b" ] && { bad "\"$1\" ist nicht zu sehen"; shot "fehlt-$RANDOM"; return 1; }
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 1
}

# Filmt, was die Befehle auslösen, und legt die Bilder als Bogen ins Protokoll.
film() {
  local name=$1; shift
  adb shell screenrecord --time-limit 6 --size 540x1200 /sdcard/film.mp4 & sleep 1.2
  adb shell "$*"; wait $!; adb pull /sdcard/film.mp4 /tmp/film.mp4 >/dev/null
  ffmpeg -v error -y -i /tmp/film.mp4 -vf "fps=25,mpdecimate=hi=400:lo=200:frac=0.02,scale=200:-1,tile=8x5" -frames:v 1 $OUT/$name.jpg
  echo "===SHOT $name==="; base64 -w 120 $OUT/$name.jpg; echo "===END==="
}
mid() { set -- $(place "$1"); [ $# -ge 4 ] && echo $((($1 + $3) / 2)) $((($2 + $4) / 2)); }

adb install -g /tmp/ankidroid.apk; adb shell appops set $ANKI MANAGE_EXTERNAL_STORAGE allow
adb install app/build/outputs/apk/debug/app-debug.apk; adb install app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk

echo "### Ohne Erlaubnis"
adb shell am start -W -n $APP/.MainActivity >/dev/null; shot 01-erlaubnis 2
tap "Zugriff erlauben"; shot 02-abfrage; tap "(Allow|Zulassen)\""; shot 03-ohne-sammlung 2

echo "### Gleiche Antworten wie Anki"
fresh; tests $APP.RealAnkiTest#answersLikeAnki
adb shell am force-stop $ANKI; mkdir -p /tmp/danach
for f in collection.anki2 collection.anki2-wal; do adb pull /sdcard/AnkiDroid/$f /tmp/danach/; done
adb pull /sdcard/Android/data/$APP/files/antworten.json /tmp/danach/
LD_PRELOAD=/tmp/uhr.so /tmp/anki/bin/python tools/vergleich.py /tmp/start/collection.anki2 /tmp/danach/collection.anki2 /tmp/danach/antworten.json || bad "Andere Ergebnisse als Anki"

echo "### Fehlerfälle"
fresh; tests $APP.RealAnkiTest#refusedAnswerIsNoticedAndRepeated,$APP.RealAnkiTest#killedProcessLosesNothing
fresh; tests $APP.RealAnkiTest#peekLeavesTheDeckAlone,$APP.RealAnkiTest#laterNeverAndEditing

echo "### Ab hier der Bau, der aufs Handy kommt"
adb install -r app/build/outputs/apk/release/app-release.apk || bad "Release lässt sich nicht installieren"

echo "### Bilder freigeben"
fresh; adb shell am start -W -n $APP/.MainActivity >/dev/null; shot 04-heute 3
tap "Einstellungen"; shot 05-einstellungen; tap "Bilder und Töne"
tap "(Use this folder|Diesen Ordner)"; tap "(Allow|Zulassen)\""; sleep 2

echo "### Ein Fach nach vorn ziehen und alle Kartenarten lernen"
film 06-film-vorn "input tap $(mid Medien)"; shot 07-medien-vorn
S=$(mid "$LERNEN"); film 08-film-start "input tap $S"
for i in 1 2 3 4 5 6; do
  shot "1$i-frage" 1.5; tap "Antwort zeigen" || break; shot "1$i-antwort"; tap "Gut" || break
done
shot 20-naechste; tap "Letzte Antwort zurücknehmen"; shot 21-zurueck
tap "Gut"; tap "Mehr zu dieser Karte"; shot 22-mehr; tap "Karte bearbeiten"; shot 23-bearbeiten 2
adb shell input keyevent BACK; sleep 1; adb shell input keyevent BACK; sleep 1

echo "### Bewegung beim Antworten und Zurücknehmen"
adb shell am start -W -n $APP/.MainActivity >/dev/null; sleep 2; [ -n "$(place "$LERNEN")" ] && tap "$LERNEN"; sleep 1
set -- $(mid "Antwort zeigen")
film 27-film-antwort "input tap $1 $2; sleep 1; input tap $(($1 + 200)) $2; sleep 1.5; input tap 110 $2"
tap "Gut"

echo "### Abbruch mitten im Lernen"
adb shell am start -W -n $APP/.MainActivity >/dev/null; sleep 2; [ -n "$(place "$LERNEN")" ] && tap "$LERNEN"
tap "Antwort zeigen"; tap "Gut"; adb shell input keyevent HOME; sleep 2; adb shell am kill $APP; sleep 1
adb shell am start -W -n $APP/.MainActivity >/dev/null; shot 24-nach-abbruch 3

echo "### Dunkel und große Schrift"
adb shell cmd uimode night yes; adb shell settings put system font_scale 2.0; shot 25-dunkel-gross 3
adb shell settings put system font_scale 1.0; shot 26-dunkel 2; adb shell cmd uimode night no; sleep 2

echo "### Schnell bis zum Ende"
for _ in $(seq 80); do
  set -- $(place "Antwort zeigen"); [ $# -ge 4 ] || break
  X=$((($1 + $3) / 2)); Y=$((($2 + $4) / 2)); adb shell "input tap $X $Y; sleep 0.5; input tap $((X + 200)) $Y; sleep 0.6"
done
[ -n "$(place "Für heute fertig")" ] || bad "Der Tag ist nicht fertig geworden"
shot 30-fertig 2; adb shell cmd uimode night yes; shot 31-fertig-dunkel 3
tap "Fertig\""; shot 32-heute-fertig 2; tap "Wissen"; shot 33-wissen-dunkel 3; adb shell cmd uimode night no; shot 34-wissen 3

echo "### AnkiDroid wie aus dem Play Store: Bilder bleiben dort"
adb shell pm clear $APP >/dev/null; adb shell pm grant $APP com.ichi2.anki.permission.READ_WRITE_DATABASE
adb install -r -g -i com.android.vending /tmp/ankidroid.apk; fresh
adb shell am start -W -n $APP/.MainActivity >/dev/null; sleep 2
tap "Einstellungen"; shot 40-play-store; adb shell input keyevent BACK; sleep 1
tap "Medien"; tap "$LERNEN"; shot 41-bild-fehlt 2; tap "Bild in AnkiDroid ansehen"; shot 42-in-ankidroid 5

echo "### Abstürze"
adb logcat -d -b crash > /tmp/abstuerze.txt
if grep -q "$APP" /tmp/abstuerze.txt; then head -60 /tmp/abstuerze.txt; bad "Absturz im Protokoll"; else echo "keine"; fi
exit $BAD
