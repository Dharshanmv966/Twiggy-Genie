# Submission pack · 26 December 2026

| Field | Value |
|---|---|
| GitHub repository link | https://github.com/Dharshanmv966/Twiggy-Genie |
| Live link to your working solution | https://twiggy-genie-nine-phi.vercel.app |
| Remote MCP endpoint | https://twiggy-genie-nine-phi.vercel.app/mcp |

Use the web app for the live link. MCP takes authenticated Streamable HTTP POST requests. See [test access](../README.md#test-access).

## What you built, in 3 lines

Copy only the three lines inside the block. **387 characters** including two LF line breaks, excluding the trailing newline. Limit 600.

```text
Twiggy Genie orders simulated meals in chat or through eight authenticated MCP tools with diet, allergen and budget checks.
Try typed Hinglish, review a voice transcript or ask for your usual. Confirm the preview by tap or text and track delivery in chat.
After a timeout and rollback, one fresh live run passed 30/30 paraphrases and 34/40 official intents with zero observed violations.
```

The first version was reverted at 29/30 paraphrases. Timing pointed to token creation before interpretation, so the owner authorised a single fresh run. [See the evidence](EVAL_FAILURES.md#hinglish-retry).

## Submission checklist

- [x] Public repo created after unlock, with Git author dates on 21, 22, 23, 24 and 25 December IST. [README](../README.md) includes setup, environment example, demo login, test token, MCP connections, feature status, results and AI summary. [Architecture](../ARCHITECTURE.md) includes diagram, schema and trade-offs.
- [x] Gitleaks scanned the working tree and all Git history. Two previously reviewed false-positive fingerprints are documented in [AI usage](AI_USAGE.md).
- [x] Check the [live contract](LIVE_AUDIT.md), [40 official results](EVAL_RESULTS.md) and [known misses](EVAL_FAILURES.md). The demo worked in a fresh isolated Chrome context on the development machine.
- [ ] Open the public repo and web app signed out on a second device or network. Start a fresh demo, preview D0604, confirm and track. Keep Vercel Hobby and Neon Free available through 31 January 2027. Check usage manually. No keep-warm job.
- [ ] Rehearse [the walkthrough](WALKTHROUGH_NOTES.md), inspect the code and test your camera and microphone. Only the owner can confirm solo authorship and understanding.
- [ ] Open the [participant portal](https://indiaaiopen.acciojob.com/aiopen/). Paste the GitHub URL, web URL and three lines into the matching fields. Check the portal count and both links. The portal lists 27 December at 11:59 PM IST, while the public rules recorded in [requirements](REQUIREMENTS.md) list 26 December. Use the earlier deadline.
- [ ] Tick “My repo is public and has a README.md and ARCHITECTURE.md. I built this myself and understand every line.” only if true. Submit once, verify receipt and retain it. Links lock on submission.

No portal submission or attestation has been made by Codex.
