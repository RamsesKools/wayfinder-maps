"""Turn demo.jsonl into throwaway wayfinder maps, only to draw the mockups."""
import json, pathlib, re, sys

src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
beads = [json.loads(l) for l in src.read_text().splitlines()]
beads = {b["id"]: b for b in beads if b.get("_type") == "issue" and not b.get("ephemeral")}
TYPES = {"decision": "grilling", "spike": "research", "gate": "task"}


def edges(bead, kind):
    return [d["depends_on_id"] for d in bead.get("dependencies", []) if d["type"] == kind]


def under(bead_id, root):
    parents = edges(beads[bead_id], "parent-child")
    return bool(parents) and (parents[0] == root or under(parents[0], root))


def write(name, title, destination, ids):
    ids = sorted(ids, key=lambda i: (beads[i]["created_at"], i))
    num = {i: n for n, i in enumerate(ids, 1)}
    tickets = out / name / "tickets"
    tickets.mkdir(parents=True, exist_ok=True)
    resolved = []
    for i in ids:
        b, n = beads[i], num[i]
        front = [f"type: {TYPES.get(b['issue_type'], 'implement')}"]
        blockers = [f"{num[d]:02d}" for d in edges(b, "blocks") if d in num]
        if blockers:
            front.append(f"blocked_by: [{', '.join(blockers)}]")
        if b["status"] == "in_progress":
            front += [f"claimed_by: {b.get('assignee')}", f"claimed_at: {b['started_at']}"]
        short = i.removeprefix("pantry-")
        body = f"# {b['title']}\n\n## Question\n\n`{short}` {b['issue_type']}. {b.get('description', '')}\n"
        slug = re.sub(r"[^a-z0-9]+", "-", b["title"].lower()).strip("-")
        file = f"{n:02d}-{slug}.md"
        if b["status"] == "closed" and not any(
            i in edges(x, "supersedes") for x in beads.values()
        ) and b["issue_type"] != "feature":
            body += f"\n## Answer\n\n{b.get('close_reason', 'Closed')}\n"
            resolved.append(f"- [{b['title']}](./tickets/{file}): {b.get('close_reason', 'Closed')}")
        elif b["status"] in ("closed", "deferred"):
            body += f"\n## Ruled out\n\n{b['status']}\n"
        (tickets / file).write_text("---\n" + "\n".join(front) + "\n---\n\n" + body)
    (out / name / "map.md").write_text(
        f"# {title}\n\n## Destination\n\n{destination}\n\n## Decisions so far\n\n"
        + "\n".join(resolved) + "\n"
    )


write("pantry-flat", "Pantry (all beads, parents dropped)", "Every permanent bead of the demo.", beads)
for root in ("pantry-8bg", "pantry-mol-0s2"):
    b = beads[root]
    write(root, b["title"], b.get("description", ""), [i for i in beads if under(i, root)])
