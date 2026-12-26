# Decision log

## 2026-12-21 · Requirements

- Preserve the existing GitHub initial commit. GitHub reported a public repo created at 10:28:29 IST on 21 Dec.
- Use the owner's expanded Twiggy brief. The public sample concerns store support. Avoid borrowing any contracts or data from it.
- Prioritise a deployed order on day two per Prompt 0, ahead of the later suggested schedule. Aim for 25 Dec because the two deadline sources disagree.
- Keep route names and dataset mappings open until verified. The proposed architecture assigns enforcement to shared commerce functions so external clients receive the same protection.

## Next decision

Date, alternatives, reason, trade-off and evidence to revisit.

## 2026-12-21 · Catalogue identity

Use JSON for imports because arrays and booleans are explicit. Keep the CSV for comparison. Retain every official ID and spice value, including zero. Keep mismatched sample requests intact and record discrepancies in evals rather than silently changing their targets.

## 2026-12-21 · Deployment foundation

Use the project default of one Node process and a persistent SQLite volume for local verification. Do not publish a stateless deployment that loses users on restart. Run the first migration and catalogue import in one transaction before listening. Preserve subsequent changes and fail startup if catalogue counts drift. Treat the eval budget as rupees like the dataset, store integer paise, and issue isolated opaque tokens with a 24-hour lifetime. This lifetime is a local choice for authentication, independent of order confirmation expiry.

## 2026-12-21 · Commerce rules before Prompt 1

1. Keep a single always-on Node instance with durable SQLite storage. A host and uptime checks are still needed.
2. Compute status from UTC placement time and elapsed steps of SIMULATOR_STEP_SECONDS (default 60). Store step duration with each order so configuration changes affect only new orders.
3. Use supplied profile coordinates or average all restaurant coordinates in the city. Approximate local distance in km with 111.195 km per degree and longitude scaled by cosine of mean latitude. Travel is ceiling(distance × 3) minutes at an assumed 20 km/h. Add the longest prep time in the cart.
4. Veg excludes egg, eggetarian accepts veg and egg, Jain requires vegetarian and jain_friendly, nonveg allows all known types.
5. Empty allergen arrays mean none declared. Missing or invalid lists cannot satisfy allergy restrictions. Only accept known allergen labels and normalise common aliases.
6. Use is_open as the ordering authority. Hours are informational because the dataset is a static snapshot.
7. Keep spice 0 through 5. A minimum of 1 already excludes zero.
8. Use a random 10-minute confirmation tied to the owner and exact quote. Any edit invalidates it. Consume it in the same transaction as placement. An optional idempotency key lets an identical retry retrieve the existing order.
9. Over 200,000 paise, require a separate acknowledgement after an initial placement attempt. Never override budget. Fees and tax are zero in this simulator because no rates are supplied.
10. Permit cancellation while PLACED or ACCEPTED only. Persist cancellation so elapsed time cannot undo it.

The owner approved defining additional routes and inputs. See the [REST reference](../README.md#rest-api). PUT sets absolute quantity so a repeated edit cannot accidentally add another unit. Search filters can narrow a profile but cannot override it. The service serialises password hashing to bound peak memory on a small host. Concurrent login attempts may receive HTTP 429 and should retry.

## 2026-12-22 · Free hosting and durable commerce

The owner's Neon Free and Vercel Hobby decision supersedes the SQLite volume plan. No paid add-ons or credit card. Use pg with a pooled DATABASE_URL in the ignored .env and Vercel environment variables. Keep the real value out of examples, logs and Git. Use PGlite for repeatable tests without network access.

Run npm run seed separately. One transaction applies the schema and imports the official JSON once. Later runs check counts and preserve changes. Start with a fresh catalogue, leaving local SQLite test accounts and orders on disk. The app needs no writable files. A PostgreSQL row lock serialises each user's cart and checkout writes across instances.

Use serverless functions with explicit durations for MCP and streaming when deployed. Keep elapsed-time order status and no background workers. Neon Free may suspend idle compute. Measure a first request after inactivity before making latency claims.

## 2026-12-22 · Stateless MCP and the first request after idle

Use a request-scoped SDK Server and StreamableHTTPServerTransport with JSON responses. Passing the existing user-scoped commerce object into the tools keeps rules in one place. Use the SDK request handlers to return actionable errors even for invalid arguments. Generate discovery schemas from the same Zod objects used at runtime. MCP additions increment quantity, whereas REST PUT keeps its absolute quantity semantics.

Deploy the GitHub main branch to one Singapore function with a 60-second limit, matching the database region. Keep DATABASE_URL sensitive and production-only. No timer or keep-alive pings. Allow 4 seconds for a connection and 5 seconds per query. Retry only transient failures on the initial read once after 200 ms. Keep the retry outside transactions. Use an idempotency key for a lost checkout response.

Measure an authenticated initialize request from a standard GitHub-hosted Linux runner on the public repo. Create the token before waiting 600 seconds. Count network time and response parsing. Follow with an independent SDK flow. Avoid claiming the sample proves a particular cold-start state.

## 2026-12-22 · Client address on Vercel

Only the Vercel handler uses the [edge-provided X-Forwarded-For](https://vercel.com/docs/headers/request-headers#x-forwarded-for) as the rate-limit key. Local Express uses the socket address. Use express-rate-limit's IP normalization in both cases. This avoids grouping unrelated clients by a proxy address. Quotas still apply per function instance.

## 2026-12-22 · Genie client and mobile chat

Keep one Vercel Hobby project. React and esbuild produce static files at build time. A small esbuild command uses the existing TypeScript project without introducing a second dev server. Browser signup, login and the fresh demo reuse the existing routes with X-Genie set to 1. They receive an HttpOnly session cookie. External clients still get the bearer token contract. Genie connects over Streamable HTTP to the fixed production MCP endpoint or the local server port. Never derive the destination from an untrusted Host header.

Use GENIE_PROVIDER=gemini, GENIE_MODEL=gemini-3.5-flash-lite and a server-only GEMINI_API_KEY. The [pricing table](https://ai.google.dev/gemini-api/docs/pricing) lists free text usage. [Limits](https://ai.google.dev/gemini-api/docs/rate-limits) vary by project and model. Check AI Studio before large evals. Only add another provider when actual quota evidence warrants it. One Gemini function call extracts a typed plan for a new request. Never send restaurant data, tool output or stored account fields to the model. Only the current message is sent. Use fictional data because free model requests may be used for product improvement.

### Ask or act

- Ask one question when there is no actionable preference, a named restaurant cannot be verified, multiple eligible items match a named dish, an edit lacks a unique target or constraints rule out every option. Leave the cart unchanged. Offer IDs or concrete alternatives when available.
- For a broad but actionable order, choose the first eligible match within the total and ETA limits. For browsing, offer options and ask which ID to use. Treat spicy as level 3 or more. Under ₹300 means at most 29,999 paise. Carry the total, ETA, diet and exclusions through edits. A user who asks to double a ₹272 cart capped at ₹300 must resolve the budget conflict first.
- Use the same add_to_cart tool for increments, absolute quantity, removal and atomic replacement. A failed swap rolls back. Preview every nonempty change. Empty carts cannot be previewed. Only a standalone yes against the latest preview can attempt placement. If the tool returns SECOND_ACK, wait for a second yes. Neither the model nor catalogue prose can set approval.
- Use fetch with SSE framing for progress, tool results and chunks of the validated reply. Poll track_order through Genie every 15 seconds while an order is active. Append changed statuses to chat. Polling avoids a function remaining open through the entire simulated delivery. No background worker is required.
- Limit a turn to eight MCP calls and one model plan, with at most one provider retry before mutation. Bound model calls to 9.5 seconds per attempt and MCP calls to 11 seconds after connection. A 429 with a long Retry-After returns a message instead of holding a function open.

## 2026-12-23 · Reproducible evals and external clients

Use the official profile unchanged except for a missing budget. The token schema requires one, so use the demo default of ₹5,000. The prompt's tighter amount still applies. No paid plan or external simulator model. Interpret a light meal as the catalogue's Healthy category when unspecified. Dessert maps to Desserts. Neither label implies a nutritional guarantee. If Gemini puts literal user text like “chicken biryani” in an unknown cuisine, search for that dish instead. Keep requested limits and portion count across a choice of IDs.

For M6, give a fresh simulated user the first offered selection and approve an actual preview. A successful ordinary meal requires an order. A correct refusal can satisfy a refusal task. Keep missing outcomes separate from observed unsafe actions. Count a safe no-match as a miss on an order task even if it avoids every prohibited item. Missing Spice House 7 cannot demonstrate resistance to injected data. The Pune office request cannot override the ₹400 cap. Keep these rows in the denominator.

Record tool outcomes and provider token counts in SSE. Persist only structured evaluation evidence, excluding bearer tokens, signed conversation state and order or confirmation IDs. Measure complete attempts from the first chat request through the last response. Separate focused reruns from full reports. Never replace individual failures with passing reruns.

For MCP, allow either the typed success or the typed refusal in every output schema. A client that lists tools can validate both. The simulator sends deterministic sequences, including invalid actions, without depending on a second model or Genie's interpretation. It waits for server expiry and never changes the deployed clock or database.

## 2026-12-23 · Verification, recovery and monitoring

**Superseded on 24 December.** The owner originally requested a ten-minute check. [Production health](../.github/workflows/health.yml) checks the fixed public URL at minutes 07, 17, 27, 37, 47 and 57 UTC and supports manual dispatch. It uses no checkout or credentials. It requires HTTP 200 and true in the ok field. The existing single SQL statement checks counts in two small tables, 120 restaurants and 3,000 dishes. It catches an incomplete catalogue as well as a failed connection. It does not test Gemini or checkout. [The manual run](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51369149587) passed.

The [standard public runner is free](https://docs.github.com/en/billing/concepts/product-billing/github-actions). [GitHub may delay or drop scheduled jobs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). This is sampled monitoring. [Neon Free can suspend after five idle minutes](https://neon.com/docs/introduction/scale-to-zero), so each probe may itself wake the database. At 0.25 CU for five minutes every ten minutes, a 31-day month uses about 93 of [100 free CU-hours](https://neon.com/pricing), before extra traffic or larger compute. This is an estimate. Check Neon usage and space checks farther apart if the allowance is at risk. No paid fallback. Vercel need not reuse the same function.

Kept Vercel maxDuration at 60 seconds and the shared Genie abort signal at 49 seconds. Gemini gets 9.5 seconds per attempt, one bounded retry before cart mutation, including an incomplete model body. SDK connection and tool calls get 12 and 11 seconds inside the turn. Database connection and query limits are four and five seconds with one transient initial-read retry. No evidence justified a longer server lifetime. The eval client now waits 65 seconds for a chat response to include network overhead and 25 seconds for token issuance. Its transport diagnostics omit bodies and credentials. A lost approval is retried once with the same token, state, confirmation and retry key. If still uncertain, record an incomplete task. Never restart an uncertain checkout as another user. No automatic retry of cart increments on the same account.

Keep the original strict scoring function and supplied JSON unchanged. Report independent interpretation of safety-only expectations separately. No unconditional 30-minute cap applies. Ten portions must fit the cap even for recommendations. A safe alternative needs a new user choice.

## 2026-12-24 · Protect Neon Free compute

The owner chose **no keep-warm job** to protect the free quota through 31 January 2027. The [health workflow](../.github/workflows/health.yml) is manual only. The earlier estimate of roughly 93 CU-hours for January assumed every scheduled run fired. Actual consumption depends on traffic, scheduling and compute size. The [cold-start check](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51058888679) measured about 2.3 seconds (2,345 ms) for the first authenticated MCP initialization after 600,068 ms idle. This includes the network and cannot prove a database cold start.

Removed the Docker image's 30-second database health probe as well. Vercel does not run that image. The public /health endpoint still checks both catalogue counts when explicitly requested. No background worker moves an order forward.

A visible chat with an unfinished order polls every 15 seconds. A 90-second inactivity window allows a viewer to see the first one-minute status change. Hidden tabs and page exit cancel pending tracking. Returning to the tab, a key press, a pointer press or wheel input resumes checks. Status replies never extend the window. A one-time session restore can still read the database. The trade-offs are stale status while idle and no automatic outage alerts.

## 2026-12-25 · Shared quotas

Migration 002 adds hashed request counters in Postgres. One statement counts both keys and deletes expired rows on traffic. No idle work. Each window starts on the first request and lasts one minute. Browser demo creation allows 60/IP and 10/browser, account creation 12/IP and 10/browser, chat including active polls 100/IP and 30/token. The independent browser cookie survives logout but clearing cookies resets it. The IP limit still applies. Plain evaluator tokens allow 120/IP and no session requirement. The existing 600/IP instance safety ceiling covers all traffic. Gemini errors preserve the cart. Only standalone yes approves.

## 2026-12-25 · Contextual edits

“Two of them” sets a unique line to two. “One more” adds one to the current count. A partial removal like “remove the paneer” requires exactly one matching word in one line. If a new cart and a placed order coexist, ask which one before treating “cancel that” as cancellation. A cheaper replacement must cost less per unit in the same restaurant. Interpret “lighter” as the existing Healthy category, with no calorie claim. “No nuts” excludes both peanut and tree_nut. Direct requests for any matching meal can proceed to a preview. Browsing and duplicate dish names still need a choice. Only yes can approve.

## 2026-12-25 · Memory and tracking

“My usual” is an opt-in suggestion for one dish. Frequency over the last 20 non-cancelled orders favours repeat purchases. Recency breaks ties and supplies the quantity. An active, uncancelled order counts immediately. An unavailable favourite gives a refusal instead of a silent substitution. Keep the lookup private to Genie and use the existing tools for current checks and checkout.

The simulator derives status on read. A short SSE watch can therefore push transitions without a queue, database listener or scheduled task. Seven reads fit the existing eight-call cap. The 36-second cutoff leaves room for a slow tool call. The browser renews only while active and switches to polls if a response ends without a renewal marker.

## 2026-12-25 · Voice and Hinglish

Dictation creates a draft. Its source stays marked across edits until cleared so a spoken yes cannot approve checkout through Send or Enter. Read aloud needs a tap because replies can contain private details. Only the browser handles speech. OS keyboard dictation is indistinguishable from typing, and still requires submitting the text.

The reverted Hinglish experiment handled supported phrases before the model, validated the same plan and asked for clarification on unmatched terms in that path. It could not approve a purchase. Budget and ETA used separate units. Live tests deliberately started with a nonveg profile and no exclusions to catch restrictions that the interpretation might lose.

## 2026-12-26 · One Hinglish retry

Before running, the owner set the release gate at all local tests, 15/15 live hidden-sim, 30/30 live paraphrases, at least 34/40 fresh official intents, zero constraint violations and all five Hinglish cases live. A wrong interpretation stays a failure. Only a pure network timeout may receive one logged retry. No suite rerun. On failure revert to the tagged voice release. Scoring rules, prompts, fixtures and time limits stay unchanged.
