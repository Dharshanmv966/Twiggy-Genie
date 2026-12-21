# Twiggy Genie

India AI Open · AI Engineer · Build

**Local backend only.** There is no public deployment yet. The REST API supports signup, login, search, cart edits and simulated orders. No real payments or deliveries take place.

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

There are no shared credentials. Create a test login via signup using your own test email and password. For a fresh test profile run the following locally. The second command prints a temporary credential. Keep it out of logs and screenshots.

```sh
curl -fsS http://localhost:3000/health
curl -fsS http://localhost:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each successful request returns `{"token":"..."}` for a new user. Tokens expire after 24 hours. The [brief](docs/BRIEF.md) requires bearer access to `/mcp`. This revision does not yet accept tokens there.

## REST API

These additional paths are project choices. Send JSON and use `Authorization: Bearer <token>` on all operations after signup or login. Eval users can also access the authenticated routes. Prices in requests are rupees. Returned prices and totals with the paise suffix are integers.

| Method and path | Input and behaviour |
|---|---|
| POST /api/signup | email, password (10–128 characters) and profile (the eval fields plus address and optional location with lat and lng). Returns a token |
| POST /api/login | email and password. Returns a new token |
| GET /api/profile | Saved profile |
| POST /api/restaurants/search | Optional city, restaurant_id, cuisine, diet, allergens, min_rating (restaurant), max_price (per dish), min_spice, max_eta (minutes). Profile restrictions always apply |
| GET /api/restaurants/R001/menu | Replace R001 with an official ID. Only eligible dishes appear |
| GET /api/cart | Current user’s cart |
| PUT /api/cart | dish_id and absolute quantity 0–99. Zero removes the line |
| DELETE /api/cart | Empty the cart, including any unavailable dishes |
| POST /api/orders/preview | Empty JSON object. Show items, constraints, total and ETA before requesting approval |
| POST /api/orders | confirmation_id, confirmed set to true after consent, optional idempotency_key. On SECOND_ACK ask again and only after another yes resend with second_ack true |
| GET /api/orders/:id | Replace :id with the returned order_id |
| POST /api/orders/:id/cancel | Empty JSON object. Allowed in PLACED or ACCEPTED |

A preview expires after ten minutes, another preview or any cart change. Repeating a successful confirmation with the same idempotency key retrieves the existing order. See [the simulator rules](docs/DECISIONS.md) for diet, travel, approval and cancellation assumptions. Set SIMULATOR_STEP_SECONDS to 1–86400 seconds before starting the server. New orders default to 60 seconds per step.

## Feature status

| Scope | Evidence |
|---|---|
| Source catalogue and automatic seed | Verified by test, including all 3,120 IDs across two starts |
| Health and eval token issuance | Working locally, checked over HTTP |
| M1 accounts, M2 search, carts and orders | Verified by local REST and service tests |
| M3 MCP tools and authenticated calls | Not started. The deployment probe received 404 |
| M4 Genie and M5 ordering guardrails | Genie pending. Service tests cover diet, allergens, budget and high totals. Injection tests pending |
| M6 official evals | Not started |
| Public deployment, incognito, Inspector, uptime | Unverified |
| Optional and bonus work | Not started |

See [individual checks](docs/REQUIREMENTS.md) and [architecture](ARCHITECTURE.md).

## Verification and eval results

Nine Vitest tests passed locally. No official intents have run (0 of 40). Success, violations, average calls, latency and cost are unmeasured. There is no eval runner yet.

`npm run check:deployment -- http://localhost:3000` checks anonymous MCP rejection first, then health, two fresh tokens, SDK initialization and all eight typed tool names. Use an HTTPS origin for a deployed service. This probe fails today at the first check. It cannot establish long-term uptime or replace a manual Inspector session and full eval run.

To repeat the history scan with Gitleaks 8.30.1 run `gitleaks git --log-opts="--all --full-history" --redact .` from a complete clone.

## AI usage log

On 21 December 2026 Codex extracted requirements, audited the supplied dataset, wrote the startup service and deployment probe, tested restarts and scanned Git history. Codex also implemented the commerce service and exercised a simulated order over HTTP. The owner supplied the brief, catalogue and revised planning guidance and authorised the additional API paths. See [AI usage](docs/AI_USAGE.md) and [decisions](docs/DECISIONS.md).
