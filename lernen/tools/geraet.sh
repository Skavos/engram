#!/usr/bin/env bash
# Prüft die gebaute App auf einem laufenden Emulator gegen das echte AnkiDroid.
# Braucht /tmp/start (testsammlung.py), /tmp/ankidroid.apk, /tmp/uhr.so und /tmp/anki.
# Löscht die Sammlung auf dem Gerät: nur für Emulatoren, nie für ein echtes Handy.
set -u
case "$(adb shell getprop ro.kernel.qemu)$(adb shell getprop ro.boot.qemu)" in *1*) ;; *) echo "Kein Emulator, Abbruch."; exit 1;; esac

APP=io.github.skavos.lernen; ANKI=com.ichi2.anki; OUT=/tmp/bilder; BAD=0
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

echo "### Bilder freigeben und lernen"
fresh; adb shell am start -W -n $APP/.MainActivity >/dev/null; shot 04-start 3
tap "Bilder und Töne"; shot 05-ordner 2; tap "(Use this folder|Diesen Ordner)"; tap "(Allow|Zulassen)\""; shot 06-danach 2
tap "Medien"
for i in 1 2 3 4 5 6; do
  shot "1$i-frage" 1.5; tap "Antwort zeigen" || break; shot "1$i-antwort"; tap "Gut" || break
done
shot 20-zurueck; tap "Zurück\""; shot 21-wieder-da

echo "### Abbruch mitten im Lernen"
tap "Gut"; adb shell input keyevent HOME; sleep 2; adb shell am kill $APP; sleep 1
adb shell am start -W -n $APP/.MainActivity >/dev/null; shot 22-nach-abbruch 3

echo "### Dunkel und große Schrift"
adb shell cmd uimode night yes; adb shell settings put system font_scale 2.0; shot 23-dunkel-gross 3
adb shell settings put system font_scale 1.0

echo "### Abstürze"
adb logcat -d -b crash > /tmp/abstuerze.txt
if grep -q "$APP" /tmp/abstuerze.txt; then head -60 /tmp/abstuerze.txt; bad "Absturz im Protokoll"; else echo "keine"; fi
exit $BAD
