# Twiggy Genie architecture

## Commerce storage

```text
Official JSON → Zod → one-off migration and seed → PostgreSQL
                                                      ↑
Express → bearer authentication → commerce → pg connection pool
```

The [seed command](scripts/migrate.ts) takes a transaction-scoped advisory lock, applies the [schema](migrations/001_commerce.sql) and imports all rows before recording version 1. A failure rolls back. Repeating it validates the schema version and catalogue counts. [Startup](src/server.ts) opens a pool without importing files. Health returns 503 on unavailable storage or incorrect counts.

| Table | Stored data |
|---|---|
| restaurants | Official ID, city, remaining fields as JSON |
| dishes | Official ID, indexed restaurant foreign key, integer paise and remaining fields as JSON |
| users | Local ID, profile JSON with diet, city and allergens, integer budget in paise |
| tokens | SHA-256 digest of a random 32-byte bearer credential, user foreign key, UTC expiry |
| accounts | Unique email and user ID, random salt and scrypt hash |
| cart | Composite user and dish key, quantity |
| previews | One random ID per owner, exact quote, expiry and second approval prompt state |
| orders | UUID, owner, immutable quote, confirmation, optional per-user retry key, placement time, step duration and cancellation time |

[Auth](src/auth.ts) resolves each token to a user before commerce operations. [Catalogue](src/catalogue.ts) intersects profile rules with request filters. [Commerce](src/commerce.ts) calculates the cart from current prices and compares the full quote again on placement. A PostgreSQL transaction holding a lock on the owner row consumes the preview, creates the order and clears the owner's cart together. Rejected cart edits roll back. A client must collect consent honestly. A server cannot prove what a human saw from a bearer request alone.

[Express](src/app.ts) limits JSON bodies and request rates. It validates profile inputs and city membership, then writes the user and token digest atomically. The same bearer middleware validates REST and MCP credentials. Expired credentials are refused. Expired record cleanup remains pending. JSON keeps the import small but requires explicit validation and filtering when read. PGlite runs SQL locally for tests. Its single connection cannot reproduce concurrent network transactions, so the checkout race was also exercised on PostgreSQL 19.

## Request path

```text
Inspector / SDK → POST /mcp → bearer middleware → SDK transport → Zod tools ┐
REST client     → /api/...  → bearer middleware → Express routes           ├→ commerce → Neon
signup / login / POST /api/eval/token → identity and token service ────────┘
```

[The Vercel entry](api/index.ts) shares one pool per function instance. [Express](src/app.ts) resolves the bearer digest and expiry before constructing a user-scoped commerce service. [MCP](src/mcp.ts) creates an official SDK Server and Streamable HTTP transport per request. Responses use JSON and the transport closes with the response. No client needs to return to the same function instance. Genie will use an SDK client when implemented.

[Tool definitions](src/tools.ts) derive discovery schemas from Zod and parse arguments and successful outputs. Strict inputs exclude owner IDs, addresses and client-supplied prices. Responses include structuredContent and text for compatibility. Tool errors carry a code and next step. Logs record user ID, known tool name, argument count and outcome. Catalogue descriptions appear only as untrusted_description. The server has no instruction interpreter for those fields. A future LLM client still needs its own tests.

## One order

1. Search intersects the authenticated profile with request filters. Search-only limits such as max_eta are per call. A client should check the final quote against the request. Availability follows is_open. The [decision log](docs/DECISIONS.md) describes the distance estimate and diet rules.
2. MCP increments a line. REST PUT sets an absolute quantity. Both call the same edit transaction. Invalid edits roll back. Each successful edit removes the previous preview.
3. Preview stores an exact quote for ten minutes. The client must show it before sending confirmed=true. Above ₹2,000 an initial attempt commits a prompt flag and returns SECOND_ACK. A premature acknowledgement fails.
4. Placement locks the owner, checks any retry key, rechecks the current quote and consumes the owner-bound confirmation with the order insert and cart clear. Only an identical key and confirmation can retrieve the same existing order.
5. Tracking reads placed_at and the stored step duration. A persisted cancellation overrides elapsed time. The order needs no worker or timer.

## Deployment and trade-offs

[Vercel Hobby](vercel.json) routes API and MCP traffic to one Node function in Singapore near Neon Free. The shared duration limit is 60 seconds, including any future streaming route in this handler. Streaming chat has yet to be implemented. The static page is separate. Each instance limits its database pool to three connections. Rate limits are per instance. Neither compute service is guaranteed warm.

[Database access](src/db.ts) allows four seconds to connect and five seconds per query. A transient failure of an initial health, identity or city SELECT gets one more attempt after 200 ms. The retry excludes transactions and token issuance writes. For example, a lost placement response could follow a successful commit. Replaying writes blindly could duplicate an action. The [idle check](scripts/check-idle.ts) measures end-to-end authenticated initialization from outside Vercel.

## Five-day plan (IST)

| Date | Deliverable | Exit check |
|---|---|---|
| 21 Dec | Resolve data and contract questions, then seed, authenticate, filter and calculate carts | Repeat import, compare two users and reproduce the headline search |
| 22 Dec | Deploy one full MCP order flow with preview, enforcement and simulator | From a real remote client search → menu → add → view → preview → approve → place → track. Reject expired approval and retry safely |
| 23 Dec | Finish all tools including cancellation, build streaming Genie with edits and live cart | Compare browser and external client state and test second approval |
| 24 Dec | Run 25+ official intents plus adversarial tests. Fix failures before optional features | Publish measured results and retest live after restart |
| 25 Dec | Audit every requirement, document setup, scan history, practise walkthrough | Check both links in incognito on another network and review three lines before owner submits |

Reserve 26 Dec for contingency. Commit real changes each day and log evidence after each slice.
