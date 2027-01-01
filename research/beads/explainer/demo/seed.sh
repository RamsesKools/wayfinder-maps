#!/bin/bash
set -e
# run inside a bd workspace
new() { bd create "$@" --silent; }
mkdir -p .beads/formulas
cat > .beads/formulas/ship-feature.formula.toml <<'T'
formula = "ship-feature"
description = "Design, build, review and release one feature."
version = 1
type = "workflow"

[vars.feature]
description = "Feature name"
required = true

[[steps]]
id = "design"
title = "Design {{feature}}"

[[steps]]
id = "signoff"
title = "Sign off the {{feature}} design"
type = "gate"
needs = ["design"]
[steps.gate]
type = "human"

[[steps]]
id = "api"
title = "Build {{feature}} API"
needs = ["signoff"]

[[steps]]
id = "ui"
title = "Build {{feature}} screen"
needs = ["signoff"]

[[steps]]
id = "review"
title = "Review {{feature}}"
needs = ["api", "ui"]

[[steps]]
id = "release"
title = "Release {{feature}} after the PR merges"
needs = ["review"]
[steps.gate]
type = "gh:pr"
T
cat > .beads/formulas/health-check.formula.toml <<'T'
formula = "health-check"
description = "Routine nightly check, not worth keeping."
version = 1
type = "workflow"
phase = "vapor"

[[steps]]
id = "ping"
title = "Ping the recipe API"

[[steps]]
id = "backup"
title = "Verify last night's backup"
needs = ["ping"]
T

MS=$(new "Public beta" -t milestone -p 1 -d "Invite the first 50 cooks")
EPIC=$(new "Shopping list from recipes" -t epic -p 1 -d "Pick recipes, get one merged shopping list" -l shopping)
DEC=$(new "Decide unit conversion approach" -t decision -p 1 --parent $EPIC -d "Table lookup or library?" -a ana)
SPIKE=$(new "Spike: parse free-text ingredients" -t spike -p 1 --parent $EPIC -a agent-1)
MODEL=$(new "Ingredient data model" -t task -p 1 --parent $EPIC -a ben)
MERGE=$(new "Merge duplicate ingredients" -t feature -p 1 --parent $EPIC)
SUB1=$(new "Normalize ingredient names" -t task --parent $MERGE)
SUB2=$(new "Add up quantities" -t task --parent $MERGE)
UI=$(new "Shopping list screen" -t story -p 2 --parent $EPIC -d "As a cook I tick items off in the shop" -l ui)
BUG=$(new "Metric cups rounded to zero" -t bug -p 0 -d "250 ml shows as 0 cups" --deps discovered-from:$SPIKE)
DEPS=$(new "Upgrade web framework" -t chore -p 3)
OLD=$(new "Export list as PDF" -t feature -p 3 --external-ref gh-142)
NEW=$(new "Share list by link" -t feature -p 2 -d "Replaces PDF export")
OFF=$(new "Offline mode" -t feature -p 4)

bd dep add $SPIKE $DEC
bd dep add $MODEL $DEC
bd dep add $MERGE $MODEL
bd dep add $SUB2 $SUB1
bd dep add $UI $MERGE
bd dep add $MS $EPIC
bd dep add $OFF $UI -t related
bd supersede $OLD --with $NEW
bd defer $OFF --until 2027-04-01

bd close $DEC --reason "Own lookup table, no library"
bd update $SPIKE --claim --actor agent-1
bd close $SPIKE --reason "Regex covers 92 percent of sample recipes" --actor agent-1
bd update $MODEL --claim --actor ben
bd update $BUG --claim --actor agent-2
bd comment $BUG "Rounding happens before unit conversion" --actor agent-2
bd remember "Quantities are stored in millilitres and grams only"

MOL=$(bd mol pour ship-feature --var feature="Recipe photos" --json | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("new_epic_id") or d.get("root_id"))')
echo "MOL=$MOL"
bd close $MOL.1 --reason "Mockups agreed" || true
bd mol wisp health-check || true
