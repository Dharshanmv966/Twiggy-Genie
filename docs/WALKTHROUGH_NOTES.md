# Walkthrough notes

Rehearse with a fresh demo account and fictional data. Start with the order, then show one failed attempt. Leave time to explain what the tests cannot prove.

## Rehearsal plan

Spend five minutes on the live order, five on the transaction and guardrails, three on the eval miss, and the remaining time on trade-offs and AI use. Keep [live evidence](LIVE_AUDIT.md), [failure notes](EVAL_FAILURES.md) and [the AI log](AI_USAGE.md) open.

## 1. Follow one order

1. In [the React app](../web/main.tsx), ask for something spicy, vegetarian, peanut-free, under ₹300 and within 30 minutes. [The browser client](../web/api.ts) posts to `/genie` and reads streamed events.
2. [The HTTP handler](../src/genie/http.ts) checks the session and signed conversation state. [The SDK client](../src/genie/client.ts) connects to `/mcp` using that user's bearer token. [The turn controller](../src/genie/turn.ts) reads view_cart first.
3. [Gemini](../src/genie/provider.ts) requests temperature zero and extracts a proposed plan from the message. This still allows interpretation errors. [The interpreter](../src/genie/interpret.ts) validates it and tightens explicit constraints. For this example, the price ceiling is 29,999 paise, spice at least 3 and ETA at most 30. Menu prose never goes to Gemini.
4. search_restaurants runs through [MCP](../src/mcp.ts), [typed tools](../src/tools.ts) and [catalogue filters](../src/catalogue.ts). Search intersects profile and request limits. The live example found R025, D0604 Kadai Paneer, ₹272, spice 3, 30 minutes. It declares dairy. That matters for another user.
5. add_to_cart writes in a transaction. [Commerce](../src/commerce.ts) recomputes the cart, validates the price, ETA, diet and exclusions and rolls back an invalid edit. preview_order returns the exact quote and a ten-minute ID. The UI shows items, total, ETA, restrictions and destination. Stop here and show that no order exists.
6. Say “yes”. Genie calls place_order with the preview ID as its retry key. The database records one order, consumes the preview and clears the cart together. track_order derives status from elapsed time. Visible chat receives SSE updates and pauses after 90 seconds of inactivity. cancel_order only works while PLACED or ACCEPTED.

## 2. Why confirmation belongs in code

A model can misunderstand a user or follow misleading text. The server generates a random ID and stores the user, exact quote, expiry and prompt flag in PostgreSQL. A new preview replaces the old one. Editing invalidates it. Placement locks the user row and compares the current quote again. Missing, foreign, stale and expired IDs cannot create an order. A repeated key with the same owner and confirmation can retrieve the existing order even after consumption. It does not create a second one. An external client must still obtain real consent. The server cannot see what that client showed its human.

## 3. Ask or act

- “Make it two” with an empty cart has no target. Ask which dish and leave the cart untouched. For several matching dishes, show distinct IDs and wait for a choice.
- “Something spicy under ₹300 within 30 minutes” supplies enough constraints to search. A fitting match can enter the cart and be previewed. That still requires a separate yes. A failed search asks what can change. It cannot relax a profile restriction.

- After ordering, type “my usual”. [History](../src/genie/usual.ts) counts one vote per dish in each of your last 20 non-cancelled orders. “Yes” at the offer cannot place anything. Ask again, then type “preview usual”. Show the new quote. [These tests](../tests/history-tracking.test.ts) add a dairy allergy between offer and preview and check that paneer stays out of the cart.

## 4. Show one failure

Open [the original run](EVAL_BASELINE.md) at ID 8. The agent found no Mumbai chicken biryani. [Independent raw JSON analysis](../scripts/audit-intents.ts) finds 23 IDs. A follow-up trace showed Gemini had put “chicken biryani” into the cuisine filter. The catalogue cuisine was “Biryani”. In [interpret.ts](../src/genie/interpret.ts) an unknown cuisine phrase copied from the user's text can become the dish name. A mocked plan reproduces the old failure. The [live rerun](EVAL_RESULTS-8-15-22-29-36.md) placed two D0478 at ₹818. Delhi and Pune still had no matches. Explain why substituting a different dish silently would be wrong.

## 5. Authentication and isolation

[auth.ts](../src/auth.ts) uses salted scrypt for passwords and stores a digest of a random 24-hour token. The browser receives an HttpOnly cookie. External tests use POST /api/eval/token for a new profile and send a bearer token. [app.ts](../src/app.ts) derives the user from that credential. User IDs in a tool request cannot select a different cart. Cart queries use the owner, history uses the owner, and tracking uses both owner and order ID. [MCP tests](../tests/mcp.test.ts) try foreign IDs.

## 6. The second yes, step by step

1. [commerce.ts, cart, line 59](../src/commerce.ts#L59) sets requires_second_ack only above 200,000 paise. Exactly ₹2,000 needs one approval. The profile budget still wins.
2. For a ₹5,000 profile, eight D0604 cost ₹2,176. [preview](../src/commerce.ts#L109) stores the quote with prompted initially zero.
3. The [yes branch](../src/genie/turn.ts#L106-L114) sends confirmed=true with second_ack=false. [place, lines 137–178](../src/commerce.ts#L137-L178) checks owner, retry key, expiry and quote. An attempt to send the second acknowledgement first fails with EARLY_ACK.
4. The first normal approval [updates prompted to 1](../src/commerce.ts#L155-L160) and returns null from the transaction. [SECOND_ACK at line 177](../src/commerce.ts#L177) is raised **after commit**. Throwing inside would roll back the prompt. No order exists yet.
5. Search for `e.code === 'SECOND_ACK'` in [turn.ts, line 293](../src/genie/turn.ts#L293-L301). Genie retains the same preview and records ack=true in signed conversation state. Replaying the first request still lacks the second acknowledgement.
6. A second standalone yes sends second_ack=true. Only then can the transaction insert the order. In the live replay check, concurrent second approvals returned one order ID. The test cancelled it.

## 7. Empty and missing allergen data

An explicit [] means the dataset declares none. Missing or malformed information is unknown and cannot satisfy an allergy restriction. See eligible in [catalogue.ts](../src/catalogue.ts). A vegetarian flag alone says nothing about peanuts. No catalogue record proves the absence of cross-contact.

## 8. Why a sleeping database is fine

[Commerce lines 123–132](../src/commerce.ts#L123-L132) read placed_at, step_seconds and cancelled_at. Divide elapsed seconds by the saved duration, round down and cap the index at four. After 125 seconds with 60-second steps, the index is two, PREPARING. Cancellation takes precedence. A request after sleep sees the correct stage without a worker advancing rows. All five states were sampled live. Show the watch request in the Network panel. The server checks track_order up to seven times in that response. The client appends changed statuses, renews short streams and falls back to 15-second polls on failure. Hidden tabs and idle users can miss a stage.

A keep-warm ping would wake Neon and consume free compute even without orders. The health workflow is manual. [Request counters](../src/limits.ts) expire on writes. Plain eval creation allows 120 per IP per minute, chat 100 per IP and 30 per token. A user can clear a demo cookie, so it cannot replace the IP limit. Gemini may return 429, 503 or time out. After bounded recovery a failed plan leaves the cart unchanged. Commands such as view cart, make it two and track can go directly to the tools.

## 9. How to explain the numbers

The final [40 rows](EVAL_RESULTS.md) give 34 strict successes, zero observed violations, 201 tool results and 20 orders. The earlier manual reading credited two safe refusals for 36. Do not present that interpretation as the primary result. The 15 MCP cases and 30 paraphrases were separate. For an AI judgement example, the first paraphrase run passed 17. “Remove the paneer” left paneer and rice together. A unique name word now selects one line, and the structured rerun kept only D0606. Codex generated the tests and fixes. Explain how the independent catalogue, rejected tool calls and browser observations checked the output.

## Bonus demo and phone checklist

1. In Android Chrome, open the live link with an empty composer. Deny microphone access first. Verify typing still works. Allow access in site settings, then dictate “show me something spicy under three hundred rupees”. Check that the editable draft appears with no chat message until you tap Send.
2. Request D0604 with the demo profile and tap Read aloud on the preview. Listen for ₹272 and the restrictions. Try Stop reading. Speak “yes” into the app mic. The draft should show “yes”, Send should be disabled and the preview should remain. Clear it and type yes or tap Yes, confirm. Check that only one order appears. Repeat with eight D0604 and check for two separate approvals.
3. In [voice.tsx](../web/voice.tsx), recognition only fills a draft. The app remembers its source until cleared. Playback needs a tap. A browser can use online speech processing. No speech API key or audio upload to Twiggy is involved.
4. Explain the evidence limits. Chrome on an Android emulator transcribed synthetic audio and reported playback start and end. Physical microphone quality and audible pronunciation still need a handset check.
5. Type “kuch spicy chahiye, 300 ke andar, peanut nahi, main veg hoon”. Show the ₹300 inclusive limit, spice, vegetarian filter and peanut exclusion. Explain how [the parser](../src/genie/hinglish.ts) produces a plan and the tools enforce it. “Haan” cannot approve. Request another preview before saying yes by tap or text.
6. Explain the rollback. The first Hinglish version passed its five checks but scored 29/30 paraphrases after a timeout. The elapsed time points to token creation. Neither D0604 nor “one more please” used Gemini. The owner allowed one new run with a logged timeout-only retry rule. Case 15 passed in 1.11 seconds on its first try. The [evidence](EVAL_FAILURES.md#hinglish-retry) cannot identify the failed network component.

## 10. What to improve

Persist redacted timing evidence longer, test more ambiguous phrasing, give the user clearer ways to change constraints, and monitor free database consumption. Health checks are manual to protect free compute. An outage can go unnoticed. A city-average destination is approximate. The model can still misclassify requests. A failed checkout response warrants an identical retry or an order check before any new checkout.

## 11. Claims to avoid

- Never claim perfect language understanding, a perfect score, the private grader's result, guaranteed uptime through January, or an exact cause for each historical network failure.
- Never claim every client UI was tested. Inspector and SDK evidence differ from configuration instructions for Cursor and Claude Desktop.
- Git shows commits on all five days. Chrome used an isolated profile on the same machine. Do not claim a separate device or network, owner rehearsal or submission without doing those steps.
- Never claim all dietary information is known, real food safety, real delivery, or that an external assistant cannot misrepresent user consent.
- Never claim a continuous status push connection, production-scale concurrency tests, paid hosting, unrestricted language support or zero AI assistance. Explain the [AI usage record](AI_USAGE.md) accurately.
