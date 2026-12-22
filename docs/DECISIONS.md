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
