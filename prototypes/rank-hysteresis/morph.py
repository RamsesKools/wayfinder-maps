#!/usr/bin/env python3
"""Apply morph step N (1-5) to a map written by genmap.py: morph.py <map dir> <N>."""
import re, sys, glob, os, datetime
T = sys.argv[1] + "/tickets"
def path(n): return glob.glob(f"{T}/{n}-*.md")[0]
def blockers(n):
    return [int(x) for x in re.findall(r"\d+", re.search(r"^blocked_by: \[(.*)\]", open(path(n)).read(), re.M).group(1))]
def setb(n, bl):
    p = path(n); s = open(p).read()
    open(p, "w").write(re.sub(r"^blocked_by: \[.*\]", "blocked_by: [" + ",".join(map(str, bl)) + "]", s, count=1, flags=re.M))
def add(n, typ, title, bl):
    ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    open(f"{T}/{n}-{re.sub('[^a-z0-9]+','-',title.lower())[:50]}.md", "w").write(f"---\ntype: {typ}\nblocked_by: [{','.join(map(str,bl))}]\ncreated: {ts}\n---\n\n# {title}\n\nMorph test ticket.\n")
def delete(n):
    os.remove(path(n))
    for p in glob.glob(f"{T}/*.md"):
        m = int(os.path.basename(p).split("-")[0])
        if n in blockers(m): setb(m, [b for b in blockers(m) if b != n])
step = sys.argv[2]
if step == "1":   # new branch: 2 new tickets off the middle of the map
    add(90, "research", "Check index hosting cost", [38]); add(91, "task", "Size the index workers", [90, 44])
elif step == "2":   # extra links: a cross-chain dependency and a long-range one
    setb(55, blockers(55) + [52]); setb(66, blockers(66) + [59]); setb(75, blockers(75) + [62])
elif step == "3":   # remove links: detach two tickets from the main chain
    setb(61, [b for b in blockers(61) if b != 60]); setb(63, [])
elif step == "4":   # delete a ticket with dependents (ripple)
    delete(42)
elif step == "5":   # delete a leaf, add a late deep ticket after the last one
    delete(53); add(92, "implement", "Publish the search launch note", [67, 84, 91])
else: sys.exit("usage: morph.py <map dir> 1|2|3|4|5")
print("applied", step)
