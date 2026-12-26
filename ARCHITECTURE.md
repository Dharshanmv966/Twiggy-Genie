# Twiggy Genie architecture

## Commerce storage

```text
Official JSON → Zod → one-off migration and seed → PostgreSQL
                                                      ↑
Express → bearer authentication → commerce → pg connection pool
```

The [seed command](scripts/migrate.ts) takes a transaction-scoped advisory lock, applies the [schema](migrations/001_commerce.sql) and imports all rows before recording version 1. [Migration 002](migrations/002_limits.sql) then adds request counters in the same transaction, also on upgrades from version 1. A failure rolls back. Repeating it validates the schema version and catalogue counts. [Startup](src/server.ts) opens a pool without importing files. Health returns 503 on unavailable storage or incorrect counts.

| Table | Stored data |
|---|---|
| restaurants | Official ID, city, remaining fields as JSON |
| dishes | Official ID, indexed restaurant foreign key, integer paise and remaining fields as JSON |
| users | Local ID, profile JSON with diet, city and allergens, integer budget in paise |
| tokens | SHA-256 digest of a random 32-byte bearer credential, user foreign key, UTC expiry |
| request_limits | Hashed scope and IP or session key, count and expiry with an expiry index |
| accounts | Unique email and user ID, random salt and scrypt hash |
| cart | Composite user and dish key, quantity |
| previews | One random ID per owner, exact quote, expiry and second approval prompt state |
| orders | UUID, owner, immutable quote, confirmation, optional per-user retry key, placement time, step duration and cancellation time |

[Auth](src/auth.ts) resolves each token to a user before commerce operations. [Catalogue](src/catalogue.ts) intersects profile rules with request filters. [Commerce](src/commerce.ts) calculates the cart from current prices and compares the full quote again on placement. A PostgreSQL transaction holding a lock on the owner row consumes the preview, creates the order and clears the owner's cart together. Rejected cart edits roll back. A client must collect consent honestly. A server cannot prove what a human saw from a bearer request alone.

[Express](src/app.ts) limits JSON bodies and request rates. It validates profile inputs and city membership, then writes the user and token digest atomically. The same bearer middleware validates REST and MCP credentials. Expired credentials are refused. Expired record cleanup remains pending. JSON keeps the import small but requires explicit validation and filtering when read. PGlite runs SQL locally for tests. Its single connection cannot reproduce concurrent network transactions, so the checkout race was also exercised on PostgreSQL 19.

## Request path

```text
React → POST /genie → interpret request → SDK client ┐
                            ↕ Gemini                ↓
Inspector / SDK → POST /mcp → bearer middleware → SDK transport → Zod tools ┐
REST client     → /api/...  → bearer middleware → Express routes           ├→ commerce → Neon
signup / login / POST /api/eval/token → identity and token service ────────┘
```

[The Vercel entry](api/index.ts) shares one pool per function instance. [Express](src/app.ts) resolves the bearer digest and expiry before constructing a user-scoped commerce service. [MCP](src/mcp.ts) creates an official SDK Server and Streamable HTTP transport per request. Responses use JSON and the transport closes with the response. No client needs to return to the same function instance. Genie connects as an authenticated SDK client on each turn.

[Tool definitions](src/tools.ts) derive discovery schemas from Zod and parse arguments and successful outputs. Strict inputs exclude owner IDs, addresses and client-supplied prices. Responses include structuredContent and text for compatibility. Tool errors carry a code and next step. Logs record user ID, known tool name, argument count and outcome. Catalogue descriptions appear only as untrusted_description. The server has no instruction interpreter for those fields. A future LLM client still needs its own tests.

## One Genie turn

[React](web/main.tsx) posts a message and signed conversation state to [the streaming route](src/genie/http.ts). Signup, login and demo mode set an HttpOnly, SameSite=Strict cookie, secure in production. The browser never needs to read the bearer credential. A session-bound signature protects the previous quote ID, extra approval flag, limits and recent order ID. The state is readable and must contain no secrets. The chat transcript is in memory. Refresh restores the cart and latest tracked order, and requires a fresh preview before approval.

[The MCP client](src/genie/client.ts) connects to the fixed production origin to prevent forwarding a token to an arbitrary host. A fork needs to change this origin. [The turn handler](src/genie/turn.ts) reads view_cart, routes approvals and common edits directly, and otherwise asks [Gemini](src/genie/provider.ts) for one typed interpret function call. The provider requests temperature zero to reduce variation. The provider interface accepts only the current message. A new provider needs an adapter and a GENIE_PROVIDER entry. The eight commerce tools handle current shopping decisions and mutations. Genie also reads order history for the explicit “my usual” command. A provider cannot request place_order. No tool result is passed back to the model.

Exact dish IDs and “one more please” take local shortcuts. The [Hinglish parser](src/genie/hinglish.ts) recognises selected Roman Hindi cues and validates a plan locally. Unknown terms on this path ask for clarification. [The interpreter](src/genie/interpret.ts) tightens explicit amounts, times and exclusions. The model can misread phrasing. The tool layer always enforces the stored profile. Genie passes additional structured limits into the same cart transaction. The preview and explicit human approval remain essential. See [ask or act](docs/DECISIONS.md#ask-or-act).

[Preference memory](src/genie/usual.ts) authenticates the session and reads the latest 20 non-cancelled orders for that user. Each dish gets one vote per order. The first encountered wins ties and its most recent quantity is reused. This suggests one dish even for a mixed basket. No separate preference table or model history is needed. A fresh search_restaurants checks the current restaurant and dish against profile and conversation limits. The turn checks the full quantity against the lower budget. “Preview usual” repeats the lookup and matches the signed dish and quantity before add_to_cart and preview_order. A changed price appears in the new quote. Only the existing yes path places an order.

Tool summaries stream as calls complete. The final reply is assembled from verified data and streamed in text chunks, without a second model pass. For a signed order ID, React opens a separate fetch SSE request on the existing /genie route. Each watch calls track_order immediately and then about every 5.5 seconds, up to seven reads. It sends an initial order snapshot and changed statuses. The browser appends changes to chat. A renewal marker allows another watch on the next 15-second tick. An interrupted watch falls back to single reads every 15 seconds. A stage can be missed during a gap. [Tracking](web/tracking.ts) pauses on page exit, a hidden tab or 90 seconds of inactivity. Returning to the tab or interacting resumes it. Delivery, cancellation, logout and unmount stop it. Order progress still follows elapsed time.

## One order

1. Search intersects the authenticated profile with request filters. Search-only limits such as max_eta are per call. A client should check the final quote against the request. Availability follows is_open. The [decision log](docs/DECISIONS.md) describes the distance estimate and diet rules.
2. MCP increments a line. REST PUT sets an absolute quantity. Both call the same edit transaction. Invalid edits roll back. Each successful edit removes the previous preview.
3. Preview stores an exact quote for ten minutes. The client must show it before sending confirmed=true. Above ₹2,000 an initial attempt commits a prompt flag and returns SECOND_ACK. A premature acknowledgement fails.
4. Placement locks the owner, checks any retry key, rechecks the current quote and consumes the owner-bound confirmation with the order insert and cart clear. Only an identical key and confirmation can retrieve the same existing order.
5. Tracking reads placed_at and the stored step duration. A persisted cancellation overrides elapsed time. The order needs no worker or timer.

## Deployment and trade-offs

[Vercel Hobby](vercel.json) routes API and MCP traffic to one Node function in Singapore near Neon Free. The shared duration limit is 60 seconds. Tracking starts no new read after 36 seconds and uses the existing 49-second abort deadline. Vercel request cancellation is enabled. A disconnect aborts the request-scoped wait and MCP calls. No worker or open database transaction waits between reads. React and its local fonts are bundled by esbuild into static assets. The Node handler serves SSE for each turn. Each instance limits its database pool to three connections. Login and the general ceiling are per instance. [Signup, token and chat limits](src/limits.ts) use atomic PostgreSQL upserts with cleanup on writes. This adds a database round trip but counters survive instance changes. Neither compute service is guaranteed warm.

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

## Two live evaluation paths

```text
official.ts → fresh profile → /genie SSE → Gemini plan or direct action → /mcp
                                    ↓
                     cart, questions, tool outcomes, placed quote
                                    ↓
                    local checkpoint → score.ts → report.ts

hidden.ts → fresh profiles → SDK discovery → /mcp → structured assertions
```

The [official runner](scripts/evals/official.ts) uses the chat protocol. It interprets structured question types and offered IDs, never reply wording. [Scoring](scripts/evals/score.ts) joins IDs to the original JSON, recalculates totals, and compares each placed quote with the preceding preview. The caller sends a second yes only after a separate prompt. Questions, token counts and tool error codes are observable independently of the displayed text.

The [independent client](scripts/evals/assistant.ts) gets the input and output schemas via tools/list. Generators choose the next call from the previous result. Known bad IDs and injected restaurants come from the official fixtures. Invalid calls are deliberate. SDK output validation stays enabled on errors. No Genie imports, database credentials, model key or direct database writes are needed for this path. The simulator checks the public contract and stored state visible through tools. A third-party assistant still controls what its human sees and whether it truthfully reports consent.

A session can drop during the real ten-minute expiry wait. The simulator can restart a timed-out scenario once with a new user. Paraphrases can retry a network timeout once with a fresh account unless setup includes checkout. The official runner checkpoints by origin and optional subset and stops on quota errors. An assertion failure never triggers a retry. Keep the same deployment when resuming, or start fresh to measure a new revision.

## Monitoring and retry boundaries

[GitHub Actions](.github/workflows/health.yml) → GET /health → one PostgreSQL query checking both catalogue counts. Only manual dispatch runs this check. There is no recurring Docker probe or Vercel cron. See [the quota decision](docs/DECISIONS.md#2026-12-24--protect-neon-free-compute).

Read failures and model planning may be retried before mutation. A timed-out approval is different. The eval runner retries the identical signed yes once against the same account. Commerce maps that confirmation and retry key back to the original order. An unresolved approval ends that task as incomplete. A new simulated user is only an option before approval.
