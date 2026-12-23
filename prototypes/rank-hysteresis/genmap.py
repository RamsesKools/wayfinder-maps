#!/usr/bin/env python3
"""Write the public synthetic 46 ticket map of the morph test: genmap.py <map dir>."""
import os, re, shutil, sys

out = sys.argv[1]
T = [
    (34, "grilling", [], "Pick who the docs search is for", True),
    (35, "research", [34], "Survey hosted search services", True),
    (36, "research", [34], "Measure docs size and churn", True),
    (37, "research", [], "Collect failed queries from support", True),
    (38, "grilling", [35, 36], "Choose a hosted or self-hosted index", True),
    (39, "prototype", [38, 44], "Prototype the index build", True),
    (40, "prototype", [34, 39, 45, 51], "Prototype the search box", False),
    (41, "task", [40], "Benchmark query latency", False),
    (42, "grilling", [41, 49], "Plan the search rollout", False),
    (44, "research", [35, 36], "Check licences of candidate engines", True),
    (45, "task", [34], "Export the docs to a fixture", True),
    (48, "research", [], "Review accessibility of search UIs", False),
    (49, "task", [], "Get a staging bucket", True),
    (51, "research", [39], "Study result snippet styles", False),
    (52, "research", [], "Collect a synonym list", False),
    (53, "research", [], "Read up on typo tolerance", False),
    (54, "grilling", [], "Decide on keyboard shortcuts", False),
    (55, "task", [], "Set up analytics events", False),
    (56, "task", [], "Compare query syntaxes", False),
    (57, "task", [56, 49], "Load the fixture into staging", False),
    (58, "implement", [42], "Build the indexer", False),
    (59, "implement", [58], "Index headings and anchors", False),
    (60, "implement", [57, 63, 58], "Serve the search API", False),
    (61, "implement", [60, 68], "Add the search box component", False),
    (62, "implement", [61], "Show results with snippets", False),
    (63, "implement", [58], "Reindex on every deploy", False),
    (66, "implement", [61], "Add keyboard navigation", False),
    (67, "implement", [62], "Highlight matched terms", False),
    (68, "implement", [], "Share UI tokens with the docs theme", False),
    (71, "implement", [48], "Add screen reader labels", False),
    (72, "implement", [71], "Announce result counts", False),
    (73, "task", [71, 48, 74], "Run an accessibility audit", False),
    (74, "task", [], "Book an audit slot", False),
    (75, "task", [73], "Fix audit findings", False),
    (76, "grilling", [77], "Decide how search is measured", False),
    (77, "research", [], "Look at search analytics tools", False),
    (78, "implement", [76], "Log queries without personal data", False),
    (79, "task", [76, 78], "Build a query dashboard", False),
    (80, "task", [76, 79], "Set zero-result alerts", False),
    (81, "implement", [76, 80], "Suggest pages for zero results", False),
    (82, "implement", [76, 79, 81, 85, 86], "Rank by click-through", False),
    (83, "implement", [76, 82], "Add an A/B switch for ranking", False),
    (84, "task", [76, 82], "Write the ranking runbook", False),
    (85, "task", [80], "Agree on alert owners", False),
    (86, "implement", [], "Store click events", False),
    (87, "task", [86], "Set a retention policy", False),
]
if os.path.exists(out):
    shutil.rmtree(out)
os.makedirs(out + "/tickets")
open(out + "/map.md", "w").write(
    "# Docs site search\n\n## Destination\n\n"
    "Readers of the docs site find the page they need through a search box that ranks well and is measured.\n\n"
    "## Notes\n\nSynthetic map for the flowchart morph test.\n\n"
    "## Decisions so far\n\n"
    + "".join(f"- [{t}](./tickets/{n}-{re.sub('[^a-z0-9]+', '-', t.lower()).strip('-')[:50]}.md): settled.\n" for n, _, _, t, d in T if d)
    + "\n## Not yet specified\n\n"
    "- **Search in other languages.** Waits until the docs are translated.\n"
    "- **Search inside code samples.** Unclear if readers want it.\n"
)
for n, typ, bl, title, done in T:
    slug = re.sub("[^a-z0-9]+", "-", title.lower()).strip("-")[:50]
    body = f"---\ntype: {typ}\nblocked_by: [{','.join(map(str, bl))}]\n---\n\n# {title}\n\n## Question\n\nWhat do we do about this?\n"
    if done:
        body += "\n## Answer\n\nSettled for the test map.\n"
    open(f"{out}/tickets/{n}-{slug}.md", "w").write(body)
print("wrote", len(T), "tickets to", out)
