# Twiggy Genie design proposal

One Node 20+ TypeScript process serves React assets built with Vite, the Express API, Genie and the official MCP SDK. The [contract](docs/REQUIREMENTS.md) names only two paths. Further routes await clarification. Seed from the [audited JSON files](docs/DATASET_NOTES.md) using original IDs, integer rupees converted to paise, and typed allergen lists.

```text
React chat, trace, cart  <-- fetch stream -->  Genie + LLM provider
                                               | SDK client
External client -------------------------------+
                                               v
                                    /mcp (Streamable HTTP)
                                               |
Commerce HTTP handlers ------------------------+
                                               v
                                   Shared commerce functions
                                               |
POST /api/eval/token --> identity service --> SQLite on persistent disk
```

## Identity and storage

- Users own profiles, sessions, a versioned cart and orders. Hash passwords with scrypt and individual salts. Store digests of random expiring bearer tokens. Use secure HttpOnly same-site cookies for web sessions, validate origin on writes and keep service credentials server-side. The eval route creates an isolated new profile and token on every request. It cannot select an existing account.
- Authenticate every MCP request before invoking a tool. Genie passes a scoped user credential through its SDK client. Resolve ownership from authentication and include it in every read and write. Keep MCP transport stateless.
- Restaurants have dishes. Versioned migrations and repeatable imports preserve user data. Cart lines reference dishes and quantities. Confirmations reference the owner and a snapshot of cart, prices, delivery details, constraints and expiry. Orders preserve item and price snapshots, status times and a unique owner plus idempotency key. Store money as integer paise, durations in minutes and UTC instants in ISO 8601.
- Limit rates and payloads. Validate with Zod, including tool results. Log user ID, tool, safe argument summary and outcome. Exclude tokens, addresses and raw transcripts.

## One order

1. Genie asks one focused question if two plausible choices remain. It calls the same tools as external clients. Keep catalogue prose out of instructions and omit unneeded free text from model context.
2. Search, add, preview and placement enforce profile restrictions and stricter request limits. Reject unknown required diet or allergen evidence and explain the gap. Compute totals with fees and taxes on the server. Check availability, opening hours and ETA from preparation plus distance-based travel. Offer safe alternatives on failure.
3. Fetch the cart after edits. Preview shows items, constraints, total and ETA. Bind a random expiring ID to that version. Genie waits for explicit approval, then asks again above ₹2,000. Keep approval state outside the model. External client consent semantics remain open.
4. In one write transaction check for an identical completed retry, validate ownership and expiry, reprice and recheck all constraints, consume the confirmation, save one order and clear that cart version. Reject key reuse with changed inputs. A changed quote requires a new preview.
5. Derive progress from persisted transition times using a configurable clock. Cancellation stops progression. Genie can push changes by streaming repeated tracking results.

## Deployment and trade-offs

Use one always-on HTTPS instance with a mounted persistent volume through 31 January 2027. Migrate and seed on boot. Verify stream forwarding, restarts, backups and restore before submission. A single SQLite writer keeps placement atomic and easy to explain but limits concurrency and horizontal scaling. If the host only offers ephemeral disk, use persistent Postgres before going live. Host, funding and model are undecided.

## Five-day plan (IST)

| Date | Deliverable | Exit check |
|---|---|---|
| 21 Dec | Resolve data and contract questions, then seed, authenticate, filter and calculate carts | Repeat import, compare two users and reproduce the headline search |
| 22 Dec | Deploy one full MCP order flow with preview, enforcement and simulator | From a real remote client search → menu → add → view → preview → approve → place → track. Reject expired approval and retry safely |
| 23 Dec | Finish all tools including cancellation, build streaming Genie with edits and live cart | Compare browser and external client state and test second approval |
| 24 Dec | Run 25+ official intents plus adversarial tests. Fix failures before optional features | Publish measured results and retest live after restart |
| 25 Dec | Audit every requirement, document setup, scan history, practise walkthrough | Check both links in incognito on another network and review three lines before owner submits |

Reserve 26 Dec for contingency. Commit real changes each day and log evidence after each slice.
