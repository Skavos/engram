# Gemeinsames für geraet.sh und wechsel.sh. Nur für Emulatoren, nie für ein echtes Handy.
case "$(adb shell getprop ro.kernel.qemu)$(adb shell getprop ro.boot.qemu)" in *1*) ;; *) echo "Kein Emulator, Abbruch."; exit 1;; esac

APP=io.github.skavos.lernen; ANKI=com.ichi2.anki; OUT=/tmp/bilder; BAD=0; LERNEN="[0-9]+ Karten? lernen"
mkdir -p $OUT
bad() { echo "::error::$*"; BAD=1; }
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
