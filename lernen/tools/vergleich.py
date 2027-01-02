"""Spielt die Antworten aus RealAnkiTest in Ankis eigener Bibliothek nach und vergleicht beide
Sammlungen Karte für Karte. Nur für die erfundene Testsammlung.

    python vergleich.py <Anfang.anki2> <von AnkiDroid.anki2> <antworten.json>

Braucht das Paket anki in der Fassung von AnkiDroid (2.25.3: anki==26.5) und LD_PRELOAD=uhr.so.
"""
import ctypes
import json
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

from anki.collection import Collection
from anki.scheduler.v3 import CardAnswer

start, droid, log = sys.argv[1:4]
clock = ctypes.CDLL(None).stelle_uhr
clock.argtypes = [ctypes.c_longlong]
answers = json.load(open(log))

there = sqlite3.connect(droid)
old = {r[0] for r in sqlite3.connect(start).execute("select id from revlog")}
written = [r for r in there.execute("select id, cid, ease, ivl, lastIvl, factor, time, type from revlog order by id") if r[0] not in old]
assert len(written) == len(answers), f"{len(written)} Einträge im Verlauf, {len(answers)} Antworten gegeben"

work = Path(tempfile.mkdtemp()) / "collection.anki2"
shutil.copy(start, work)
clock(written[0][0] - 60_000)
col = Collection(str(work))
rating = [CardAnswer.AGAIN, CardAnswer.HARD, CardAnswer.GOOD, CardAnswer.EASY]
other_order, deck = [], None
for n, (a, r) in enumerate(zip(answers, written)):
    clock(r[0])
    if a["deck"] != deck:
        deck = a["deck"]
        col.decks.select(deck)
    queue = col.sched.get_queued_cards(fetch_limit=10).cards
    first = col.get_card(queue[0].card.id)
    if (first.nid, first.ord) != (a["note"], a["ord"]):
        other_order.append(n)
    card = next(col.get_card(q.card.id) for q in queue if (q.card.note_id, q.card.template_idx) == (a["note"], a["ord"]))
    assert card.id == r[1] and card.reps == a["reps"] and a["ease"] == r[2], f"Antwort {n} passt nicht"
    states = col._backend.get_scheduling_states(card.id)
    picked = [states.again, states.hard, states.good, states.easy][a["ease"] - 1]
    if (first.nid, first.ord) != (a["note"], a["ord"]) and n:
        col.decks.select(1); col.decks.select(deck)  # wie AnswerDesk.dropQueue
    col._backend.answer_card(CardAnswer(card_id=card.id, current_state=states.current, new_state=picked,
                                        rating=rating[a["ease"] - 1], answered_at_millis=r[0], milliseconds_taken=a["millis"]))
clock(0)

columns = "id, nid, did, ord, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, data"
mine = {r[0]: r for r in col.db.all(f"select {columns} from cards")}
theirs = {r[0]: r for r in there.execute(f"select {columns} from cards")}
different = []
for cid in mine.keys() | theirs.keys():
    a, b = list(mine.get(cid, [])), list(theirs.get(cid, []))
    # Karten in Lernschritten tragen eine Uhrzeit in Sekunden: eine Sekunde Spielraum.
    if a and b and a[5] == b[5] == 1 and abs(a[6] - b[6]) <= 1:
        a[6] = b[6]
    if a and b:
        a[14], b[14] = (json.loads(x or "{}") for x in (a[14], b[14]))
        if abs(a[14].pop("lrt", 0) - b[14].pop("lrt", 0)) > 1:
            different.append((cid, "lrt"))
    if a != b:
        different.append((cid, a, b))
history = [r for r in col.db.all("select id, cid, ease, ivl, lastIvl, factor, time, type from revlog order by id") if r[0] not in old]
# AnkiDroid rechnet die Antwortzeit aus zwei Uhrzeiten zurück, die eigene Rechenzeit kommt dazu.
longer = [b[6] - a[6] for a, b in zip(history, written)]
other_history = [(a, b) for a, b in zip(history, written) if list(a[1:6]) != list(b[1:6]) or a[7] != b[7] or not 0 <= b[6] - a[6] < 1000]
counts = {d.name: (d.new_count, d.learn_count, d.review_count) for d in col.sched.deck_due_tree().children}
col.close()

print(f"{len(answers)} Antworten, {len(theirs)} Karten")
print(f"Andere Reihenfolge als Anki: {len(other_order)} {other_order}")
print(f"Karten mit anderem Lernstand: {len(different)}")
print(f"Abweichende Einträge im Verlauf: {len(other_history)}")
print(f"Antwortzeit in AnkiDroid höchstens {max(longer)} ms länger")
print("Noch offen laut Anki:", counts)
for d in (different + other_history)[:5]:
    print(" ", d)
sys.exit(bool(different or other_history))
