#!/usr/bin/env bash
# Spielt den Umzug nach: AnkiDroid aus dem Play Store weg, AnkiDroid von F-Droid her, Bilder in
# der App. Zeigt jeden Bildschirm, den der Nutzer dabei sieht. AnkiWeb wird nicht berührt: Statt
# herunterzuladen, wird die erfundene Sammlung hingelegt.
# Braucht /tmp/start (testsammlung.py), /tmp/ankidroid.apk und /tmp/fdroid.apk.
set -u
. "$(dirname "$0")/hilfe.sh"
words() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml | grep -oE '(text|content-desc)="[^"]+"' | sed 's/^[a-z-]*=//' | tr '\n' ' '; echo; }
look() { shot "$1" "${2:-2}"; words; }

echo "### Vorher: Play Store, unsere App hat schon Zugriff"
adb install -g -i com.android.vending /tmp/ankidroid.apk; adb install app/build/outputs/apk/release/app-release.apk
adb shell pm grant $APP com.ichi2.anki.permission.READ_WRITE_DATABASE
adb shell am start -W -n $APP/.MainActivity >/dev/null; look 50-vorher; adb shell input keyevent HOME

echo "### AnkiDroid löschen, von F-Droid holen"
adb uninstall $ANKI; adb shell rm -rf /sdcard/AnkiDroid
adb install /tmp/fdroid.apk || bad "Die Fassung von F-Droid lässt sich nicht installieren"
adb shell cmd locale set-app-locales $ANKI --locales de-DE
adb shell am start -W -n $ANKI/.IntentHandler >/dev/null; look 51-start 5
tap "(Mit AnkiWeb|Sync from AnkiWeb)"; look 52-nach-ankiweb 3
tap "(Zugriff auf alle Dateien|All files access)"; look 53-alle-dateien 3
tap "(Allow access to manage all files|Allow access)"; look 54-erlaubt 2
adb shell input keyevent BACK; look 55-zurueck 3
if [ -n "$(place "(Weiter|Continue)\"")" ]; then tap "(Weiter|Continue)\""; look 56-weiter 4; fi
# Anmelden geht hier nicht. „Los geht's“ legt die leere Sammlung an derselben Stelle an.
adb shell input keyevent BACK; sleep 2; tap "(Los geht|Get started)"; look 56-sammlung-leer 6
echo "--- Ordner"; adb shell ls -la /sdcard/AnkiDroid /sdcard/Android/data/$ANKI/files 2>&1 | head -20
[ -n "$(adb shell ls /sdcard/AnkiDroid/collection.anki2 2>/dev/null)" ] || bad "Die Sammlung liegt nicht im offenen Ordner"

echo "### Sammlung da, unsere App öffnen"
adb shell am force-stop $ANKI; adb push /tmp/start/. /sdcard/AnkiDroid/ >/dev/null
adb shell am start -W -n $ANKI/.IntentHandler >/dev/null; look 57-sammlung 6
rights() { adb shell dumpsys package "$1" | grep -A1 -iE "READ_WRITE_DATABASE|signatures" | head -12; }
ask() {
  adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity >/dev/null; look "$1-auf" 3
  if [ -n "$(place "Zugriff erlauben")" ]; then tap "Zugriff erlauben"; look "$1-abfrage"; tap "(Allow|Zulassen)\""; look "$1-danach" 3; fi
}
echo "--- War schon installiert"; ask 58; rights $APP
adb logcat -d | grep -iE "READ_WRITE_DATABASE|PermissionController|GrantPermissions" | tail -15
echo "--- Noch einmal geöffnet"; ask 59
echo "--- Gelöscht und neu installiert"
adb uninstall $APP; adb install app/build/outputs/apk/release/app-release.apk; ask 60; rights $APP
[ -z "$(place "Zugriff erlauben")" ] || bad "Auch neu installiert kein Zugriff"

echo "### Bilder freigeben"
tap "Medien"; tap "$LERNEN"; look 61-ohne-freigabe 2; tap "Bilder freigeben"; look 62-ordner 2
tap "(Use this folder|Diesen Ordner)"; look 63-zulassen 1; tap "(Allow|Zulassen)\""; look 64-bild-da 3
[ -z "$(place "Bilder freigeben")" ] || bad "Das Bild fehlt noch"
adb logcat -d -b crash | grep -A20 "$APP" | head -40
exit $BAD
