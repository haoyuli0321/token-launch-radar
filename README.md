# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/haoyuli33/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/haoyuli33/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A zero-dependency TypeScript pipeline and interactive dashboard that ranks **198 pre-token protocols** by implied token value, priced against live-token category comparables drawn directly from the input snapshot. Each ranked protocol includes a concrete farm plan (pre-TGE and post-TGE), browsable via an interactive board with category filters and per-protocol detail dossiers.

---

## Dashboard Preview

### Implied-Value Ranking Board
![Token Launch Radar — Implied-Value Board](screenshots/1-board.png)

### Protocol Detail & Farm Plan View
![Token Launch Radar — Protocol Detail View](screenshots/2-detail.png)

### Category Filtering
![Token Launch Radar — Filtered View](screenshots/3-filtered.png)

---

## Pipeline Architecture

The entire data pipeline runs directly on **Node 22 native TypeScript** using standard library modules only (`node:fs`, `node:path`, `node:url`) with no external runtime dependencies:

1. **Snapshot Ingestion (`lib/model.ts` · `parseSnapshot`)** — Loads `snapshot.json` from `--input` (or `/input`) and normalizes protocol & live-token datasets.
2. **Valuation & Ranking (`lib/model.ts` · `buildRadar`)** — Computes implied token valuations for pre-token protocols using live-token category comparables from the same snapshot, attaching actionable farm plans.
3. **Invariant Validation (`lib/model.ts` · `boardIssue`)** — Validates the generated ranking board against snapshot integrity checks before emitting artifacts (exits non-zero on validation failure).
4. **Artifact & Dashboard Packaging (`main.ts`, `vendor/makefun-board.ts`)** — Emits `board.json`, serializes dashboard payload `data.js` (`dataScript`), copies static dashboard assets (`dashboard/`) and validated screenshots (`screenshots/`), and seals the run with `dossier.json` (`buildDossier`) under strict size and file-count budgets.

---

## Project Structure

```text
.
├── main.ts                  # CLI entrypoint & artifact packaging pipeline (Node 22 native TS)
├── lib/
│   └── model.ts             # Snapshot parser, comparable valuation model, validator & data serializer
├── dashboard/
│   ├── index.html           # Interactive radar UI shell
│   ├── app.js               # Board rendering, protocol detail view & category filters
│   └── app.css              # Dashboard styling
├── screenshots/
│   ├── 1-board.png          # Overview ranking board capture
│   ├── 2-detail.png         # Protocol detail & farm plan drawer/view capture
│   └── 3-filtered.png       # Category-filtered board capture
└── vendor/
    └── makefun-board.ts     # Dossier packaging & budget enforcement helper
```

---

## Run It

Requires **Node.js 22+** (native TypeScript execution, no `npm install` needed).

```sh
# Place the snapshot at /input/snapshot.json; results are written to /output.
# Locally, point the input/output dirs wherever you keep them:
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts

# Or pass explicit CLI flags:
node main.ts --input /path/to/input/snapshot.json --output /path/to/output
```

### Generated Outputs

| Artifact | Description |
| :--- | :--- |
| `board.json` | Validated ranked protocol board (`{ rows }`) |
| `data.js` | Pre-serialized data script consumed by `dashboard/index.html` |
| `dashboard/` | Self-contained static interactive dashboard bundle |
| `screenshots/` | Verified UI captures (`1-board.png`, `2-detail.png`, `3-filtered.png`) |
| `dossier.json` | Budget-checked final submission dossier |

---

<sub>Entered on [make.fun](https://make.fun/?ref=vpxftj5y&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
