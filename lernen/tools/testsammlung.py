"""Builds an invented Anki collection for write tests. Never point this at real data.

Usage: python testsammlung.py <empty folder>
Needs: pip install anki==26.5 (same engine as AnkiDroid 2.25.3)
"""
import math, os, struct, sys, time, wave, zlib
from anki.collection import Collection
from anki.cards import FSRSMemoryState
from anki import import_export_pb2  # noqa: F401  (fails early if the wrong anki is installed)


def png(path, w=640, h=360):
    """A small coloured picture without extra libraries."""
    rows = b"".join(
        b"\0" + b"".join(bytes((40 + 180 * x // w, 90, 60 + 150 * y // h)) for x in range(w)) for y in range(h)
    )
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


def tone(path):
    with wave.open(path, "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(22050)
        f.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(i * 440 * 2 * math.pi / 22050))) for i in range(11025)))


def build(folder):
    os.makedirs(folder, exist_ok=True)
    target = os.path.join(folder, "collection.anki2")
    if os.path.exists(target):
        sys.exit("Folder already holds a collection, refusing to touch it.")
    col = Collection(target)
    col.set_config("fsrs", True)
    col.set_config("collapseTime", 1200)

    def deck(name, new=20, rev=200, bury=False):
        did = col.decks.id(name)
        conf = col.decks.get_config(col.decks.add_config_returning_id("Test " + name))
        conf["new"]["perDay"] = new
        conf["rev"]["perDay"] = rev
        conf["new"]["bury"] = conf["rev"]["bury"] = conf["buryInterdayLearning"] = bury
        col.decks.update_config(conf)
        d = col.decks.get(did)
        d["conf"] = conf["id"]
        col.decks.save(d)
        return did

    def add(kind, did, fields, tags=()):
        note = col.new_note(col.models.by_name(kind))
        for i, v in enumerate(fields):
            note.fields[i] = v
        note.tags = list(tags)
        col.add_note(note, did)
        return note

    def learned(card, overdue, ivl, diff=5.0):
        """Turns a new card into a review card that is due today or earlier."""
        now = int(time.time())
        card.type = card.queue = 2
        card.ivl, card.due = ivl, col.sched.today - overdue
        card.reps, card.factor = 4, 2500
        card.memory_state = FSRSMemoryState(stability=float(ivl), difficulty=diff)
        card.desired_retention, card.decay = 0.9, 0.1542
        card.last_review_time = now - (ivl + overdue) * 86400
        col.update_card(card)

    psy = deck("Psychologie")
    ged = deck("Psychologie::Gedächtnis", new=4, rev=6)
    wahr = deck("Psychologie::Wahrnehmung", bury=True)
    mathe = deck("Mathe")
    medien = deck("Medien")
    leer = deck("Fertig")

    begriffe = ["Encodierung", "Konsolidierung", "Abruf", "Interferenz", "Chunking", "Priming", "Primacy-Effekt",
                "Recency-Effekt", "Arbeitsgedächtnis", "Semantisches Gedächtnis", "Episodisches Gedächtnis", "Vergessenskurve"]
    for i, b in enumerate(begriffe):
        n = add("Basic", ged, [f"Was bedeutet {b}?", f"Erfundene Erklärung zu <b>{b}</b>, Nummer {i + 1}."], ["test"])
        if i < 8:
            learned(n.cards()[0], overdue=i % 3, ivl=3 + 4 * i, diff=3 + i % 5)
    for i in range(6):
        n = add("Basic (and reversed card)", wahr, [f"Gestaltgesetz {i + 1}", f"Erfundener Merksatz {i + 1}"])
        if i < 2:
            for c in n.cards():
                learned(c, overdue=1, ivl=10 + i)
    for i in range(3):
        add("Cloze", wahr, [f"Das {{{{c1::Auge::Organ}}}} sendet Signale an die {{{{c2::Sehrinde}}}}, Satz {i + 1}.", ""])

    for i, (f, r) in enumerate([(r"Ableitung von \(x^2\)?", r"\[\frac{d}{dx}x^2 = 2x\]"),
                                (r"Was ist \(\int_0^1 x\,dx\)?", r"\(\tfrac{1}{2}\)"),
                                (r"Satz von Bayes", r"\[P(A\mid B)=\frac{P(B\mid A)\,P(A)}{P(B)}\]")]):
        n = add("Basic", mathe, [f, r])
        if i == 0:
            learned(n.cards()[0], 0, 7)

    tmp = os.path.join(folder, "roh")
    os.makedirs(tmp, exist_ok=True)
    png(os.path.join(tmp, "verlauf bild.png")); tone(os.path.join(tmp, "ton.wav"))
    bild = col.media.add_file(os.path.join(tmp, "verlauf bild.png"))
    ton = col.media.add_file(os.path.join(tmp, "ton.wav"))
    add("Basic", medien, [f'Welche Farben siehst du?<br><img src="{bild}">', "Ein erfundener Farbverlauf."])
    add("Basic", medien, [f"Welcher Ton ist das? [sound:{ton}]", "Kammerton a, 440 Hertz."])
    col.add_image_occlusion_notetype()
    io = col.models.by_name("Image Occlusion")
    note = col.new_note(io)
    note.fields[0] = ("{{c1::image-occlusion:rect:left=.1:top=.2:width=.25:height=.3}}"
                      "{{c2::image-occlusion:rect:left=.6:top=.4:width=.25:height=.3}}")
    note.fields[1] = f'<img src="{bild}">'
    note.fields[2] = "Verdecktes Bild"
    col.add_note(note, medien)
    add("Basic (type in the answer)", medien, ["Hauptstadt von Erfundien?", "Musterstadt"])

    m = col.models.copy(col.models.by_name("Basic"), add=False)
    m["name"] = "Eigene Vorlage"
    m["css"] = ".card{font-family:serif;font-size:24px;color:#234;background:#fffbe8;text-align:left}.nightMode.card{color:#eee;background:#222}.merk{border:2px solid #a33;padding:12px}"
    m["tmpls"][0]["qfmt"] = '<div class="merk">{{Front}}</div><div id="s"></div><script>document.getElementById("s").textContent="Skript läuft"</script>'
    col.models.add_dict(m)
    add("Eigene Vorlage", medien, ["Karte mit eigener Vorlage", "Eigene Rückseite"])

    col.decks.set_current(psy)
    counts = {d.name: (d.new_count, d.learn_count, d.review_count) for d in col.sched.deck_due_tree().children}
    col.close()
    print(counts, "leer:", leer)


if __name__ == "__main__":
    build(sys.argv[1])
