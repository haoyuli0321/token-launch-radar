# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/haoyuli33/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/haoyuli33/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that ranks 198 pre-token protocols by implied token value, priced with category comparables drawn from the snapshot itself. Every row carries a concrete farm plan for farming the protocol before or after it issues a token, and an interactive dashboard presents the board with a detail view for each protocol and category filters.

## Run it

```sh
# Place the snapshot at /input/snapshot.json; results are written to /output.
# Locally, point the input/output dirs wherever you keep them:
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
# It writes board.json, the dashboard data (data.js, dashboard/, screenshots/)
# and dossier.json to the output dir.
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=vpxftj5y&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
