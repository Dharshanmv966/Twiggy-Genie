# Twiggy Genie

Round 2 · AI Engineer · Build. The planned service lets users search, review and order food through Genie or a remote MCP client.

**Planning stage.** No deployment or runnable application yet. Start with the [brief](docs/BRIEF.md), [verification checklist](docs/REQUIREMENTS.md) and [architecture and five-day plan](ARCHITECTURE.md).

## Setup

The proposed stack uses Node 20+, TypeScript and SQLite. See [.env.example](.env.example) for proposed local settings. Keep secrets in a local ignored .env file. The [official dataset](docs/DATASET_NOTES.md), install steps, migrations and start commands are pending.

## Test access

No test logins issued yet. The planned contract issues fresh tokens through `POST /api/eval/token` for bearer access to `/mcp`. Verified connection steps will follow real-client testing.

## Feature status

| Scope | Status |
|---|---|
| M1–M2 · Profiles and commerce | Not started |
| M3–M5 · MCP, Genie and safeguards | Not started |
| M6 · Official evaluations | Not started |
| Deployment and optional features | Not started |

## Evaluations

No runs yet. Report success, constraint violations, average tool calls, latency and cost across at least 25 official intents.

## AI usage log

21 Dec 2026 · Codex extracted requirements from owner-supplied materials, checked public rules and drafted the design and verification plan. See [AI usage](docs/AI_USAGE.md) and [decisions](docs/DECISIONS.md).
