# India AI Open · Round 2

Source: [participant portal](https://indiaaiopen.acciojob.com/aiopen/), supplied by the owner on 21 December 2026. The expanded problem and submission sections follow verbatim. The owner supplied the expanded FAQ and scoring panel separately. See [requirements](REQUIREMENTS.md) for the conflicting public deadline.

```text
How Round 2 works
Solo, 5 days

21 Dec, 12 AM to 27 Dec, 11:59 PM IST. No teams.
Any stack, any AI tool

Cursor, Claude Code, Copilot, v0 and more. You must understand every line you ship.
Step-wise marking

Every requirement scores on its own. Mandatory items count only if they work on your live link.
50% project + 50% walkthrough

We test your live link, then a 20-minute AI walkthrough of your code. Ranked within your level.
Your problem statement · AI Engineer · Build
Twiggy Genie: order food from any AI assistant, over MCP
How we score
Overview

In 2026 India's food apps opened their platforms to AI assistants: users order from Claude, ChatGPT or Gemini, and the app exposes its catalogue, cart and orders as MCP tools. Twiggy, a food delivery app in 6 cities, wants the same. A user should be able to say "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian" in any MCP-capable assistant or in Twiggy's own chat, and the agent should get it right, safely, every time.

You build three pieces: a small Twiggy commerce backend, the Twiggy MCP server, and Genie, Twiggy's own web agent that uses the same MCP tools.
Architecture expected

    Twiggy Commerce API: restaurants, menus, carts, orders, and an order-status simulator. Seed it from our dataset.

    Twiggy MCP server: remote (Streamable HTTP), authenticated per user, exposing the tools below.

    Genie web app: streaming chat, visible tool calls, a live cart panel.

Tech stack

Any. Suggested: Next.js or React; Node (Express or NestJS) or Python (FastAPI); Postgres (Neon, Supabase) or MongoDB; the official MCP TypeScript or Python SDK; Vercel AI SDK, LangGraph, OpenAI Agents SDK or Mastra for the agent; any LLM with tool calling (Gemini, Groq, OpenRouter).
You get

120 restaurants and 3,000 dishes (cuisine, veg or non-veg, Jain-friendly, spice level, allergens, price, prep time, rating, location) as JSON and CSV. 40 sample user intents with expected outcomes. Some restaurant descriptions contain prompt injections.
Required contract (our tests use it)

Test token for our automated tests: POST /api/eval/token with a JSON profile {"diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500} must create a fresh user with that profile and return {"token": "..."}, usable as the MCP bearer token.

Your GitHub repo must be public, created after the brief unlocks.

MCP tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order (returns a confirmation id), place_order (requires that confirmation id), track_order, cancel_order. MCP endpoint at /mcp with a bearer token per user; explain in the README how to get a test token.
Core requirements

Mandatory

    M1 Auth and profile: sign up and log in; profile with address, diet (veg, non-veg, Jain), allergens and a default budget. Every cart and order belongs to one user.

    M2 Commerce API: search with filters (cuisine, veg, price, rating, delivery ETA = prep time + distance-based travel), menus, carts, and an order lifecycle PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED driven by a simulator. Closed restaurants can't take orders.

    M3 MCP server: the tools above with typed input and output schemas, per-user auth, working from a real client (Claude Desktop, Cursor or MCP Inspector). place_order must never succeed without a valid, unexpired confirmation id from preview_order.

    M4 Genie agent: natural-language ordering on the same tools. Multi-turn ("make it two", "swap the paneer for something less spicy"). Asks one clarifying question when the request is ambiguous. Always shows a cart preview and waits for "yes" before ordering.

    M5 Guardrails in code, not just the prompt: never adds a dish with the user's allergen, never breaks their diet, asks again above ₹2,000, ignores instructions hidden in restaurant data.

    M6 Evals: a script that runs at least 25 of the sample intents end to end and reports task success, constraint violations, average tool calls, latency and cost. Results in the README.

Good to have

    G1 Streaming replies with a readable tool-call trace.

    G2 Preference memory from past orders ("your usual from Meghana's?").

    G3 Live order tracking pushed into the chat (SSE or WebSocket).

Bonus

Voice ordering (speech in and out). Hinglish. Group orders where friends add items from a shared link. Suggestions based on time of day or weather.
Evaluation checklist
Area	What we look for	Points
Auth and data model	Secure auth, per-user isolation, clean schema	10
Commerce API	Correct filters and ETA, lifecycle, closed-restaurant rules	15
MCP server	Schemas, auth, confirmation flow, works in a real MCP client	20
Agent quality	Multi-turn edits, clarifying questions, confirmation before ordering	20
Guardrails	Hidden tests: allergen and diet traps, budget traps, injected menu text	15
Evals	Reproducible script, honest numbers	10
Engineering	Deployment, README, ARCHITECTURE.md, code quality, tests	10
Bonus	Any bonus feature, working live	+30

Hidden tests: we connect to your MCP server and run 15 ordering tasks, including allergen traps, budget traps and injected restaurant descriptions.

Walkthrough will ask about: why the confirmation id lives in code, how your agent decides to ask versus act, one eval failure and what you changed.
Submit your project

Closes Sun 27 Dec, 11:59 PM IST. Links lock once you submit.
GitHub repository link *
Public repo, created after 21 Dec, 12 AM.
Live link to your working solution *
Must work without you and stay up until 31 Jan.
What you built, in 3 lines *
The AI interview starts from this. 0/600
My repo is public and has a README.md and ARCHITECTURE.md. I built this myself and understand every line.
Submit project
Before you submit

    Repo is public, with commits across the 5 days
    No secrets in the repo or its history
    Live link works in an incognito window
    README.md: setup, .env.example, test logins, feature status, AI usage log
    ARCHITECTURE.md: diagram, data model, trade-offs
    Required endpoints and tool names kept exactly

Questions about Round 2
When is the last time to submit?
Sun 27 Dec, 11:59 PM IST. Late submissions aren't accepted.
Can I change my links after submitting?
No. Links lock once you submit, so check them before you do. If we can't open your repo or live link, you get one chance to fix them and submit again.
Do I need to finish everything?
No. Every requirement scores on its own. Mandatory items only count if they work on your live link.
How is Round 2 scored?
100 core points plus up to 30 bonus, capped at 100. Final score is 50% project and 50% AI walkthrough, ranked within your level.
Can I use AI tools? Can I work in a team?
AI tools, yes. Teams, no. Round 2 is solo.
What happens in the AI walkthrough?
After you submit, our AI interviewer spends 20 minutes going through your code with you.
Can I use code I wrote before?
Start a fresh repo after the brief unlocks. Commits should be spread across the 5 days.
How long must my live link stay up?
Until 31 Jan. Use any free tier listed in the brief.
I'm working. Will my company know?
No. Your participation stays confidential.
Who do I contact for help?
Tap the chat button. We're available 9 AM to 10 PM.

How we score
100 core + up to 30 bonus, capped at 100
Auth and data modelSecure auth, per-user isolation, clean schema.10Commerce APICorrect filters and ETA, order lifecycle, closed-restaurant rules.15MCP serverTyped schemas, per-user auth, the confirmation flow, and it works in a real MCP client.20Agent qualityMulti-turn edits, clarifying questions, confirmation before ordering.20GuardrailsHidden tests: allergen and diet traps, budget traps, injected menu text.15EvalsA reproducible script and honest numbers.10EngineeringDeployment, README, ARCHITECTURE.md, code quality, tests.10BonusAny bonus feature, working live. Total is capped at 100.+30
Hidden tests: 15 ordering tasks on your MCP server, with allergen, budget and injected-text traps.
Final Round 2 score = 50% project + 50% AI walkthrough, ranked within your level.
```
