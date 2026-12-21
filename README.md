# Twiggy Genie

India AI Open · AI Engineer · Build

**Local backend only.** There is no public deployment yet. This revision seeds the catalogue, checks database readiness and issues isolated eval tokens. It cannot take an order.

## Setup

Use Node 22+ and npm from the repository root. Tested with Node 25.3.0 on macOS arm64. The pinned SQLite package includes native binaries for supported platforms.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm start
```

The default port is 3000. The first start creates `var/twiggy.sqlite` from the [official v1 dataset](data/twiggy_genie_v1/). Later starts check the catalogue without replacing existing data. See [data caveats](docs/DATASET_NOTES.md).

[.env.example](.env.example) documents the defaults. No local file or secret is required. Set production variables in the host dashboard only. Use one always-on instance, a durable writable volume mounted at `/state`, `NODE_ENV=production`, `DATABASE_PATH=/state/twiggy.sqlite` and the host's assigned `PORT`. The Dockerfile targets Node 24 and runs as user node. Its build has yet to be verified. Ensure the volume is writable by that user.

Configure the host to check `GET /health` before routing traffic. HTTP 200 means the catalogue counts match. Check MCP independently. Verify uptime, backups, restart persistence and plan coverage through 31 January 2027 before submitting.

## Test access

No interactive test logins exist yet. For a fresh test profile run the following locally. The second command prints a temporary credential. Keep it out of logs and screenshots.

```sh
curl -fsS http://localhost:3000/health
curl -fsS http://localhost:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each successful request returns `{"token":"..."}` for a new user. Tokens expire after 24 hours. The [brief](docs/BRIEF.md) requires bearer access to `/mcp`. This revision does not yet accept tokens there.

## Feature status

| Scope | Evidence |
|---|---|
| Source catalogue and automatic seed | Verified by test, including all 3,120 IDs across two starts |
| Health and eval token issuance | Working locally, checked over HTTP |
| M1 interactive accounts, M2 search, carts and orders | Not started |
| M3 MCP tools and authenticated calls | Not started. The deployment probe received 404 |
| M4 Genie and M5 ordering guardrails | Not started |
| M6 official evals | Not started |
| Public deployment, incognito, Inspector, uptime | Unverified |
| Optional and bonus work | Not started |

See [individual checks](docs/REQUIREMENTS.md) and [architecture](ARCHITECTURE.md).

## Verification and eval results

Two Vitest tests passed locally. No official intents have run (0 of 40). Success, violations, average calls, latency and cost are unmeasured. There is no eval runner yet.

`npm run check:deployment -- http://localhost:3000` checks anonymous MCP rejection first, then health, two fresh tokens, SDK initialization and all eight typed tool names. Use an HTTPS origin for a deployed service. This probe fails today at the first check. It cannot establish long-term uptime or replace a manual Inspector session and full eval run.

To repeat the history scan with Gitleaks 8.30.1 run `gitleaks git --log-opts="--all --full-history" --redact .` from a complete clone.

## AI usage log

On 21 December 2026 Codex extracted requirements, audited the supplied dataset, wrote the startup service and deployment probe, tested restarts and scanned Git history. The owner supplied the brief, catalogue and planning guidance. See [AI usage](docs/AI_USAGE.md) and [decisions](docs/DECISIONS.md).
