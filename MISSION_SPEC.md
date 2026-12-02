# SignalGrid Daily — Reddit's Game of the Day Hackathon (`$35,000 USD`)

- **Hackathon:** Reddit's Game of the Day Hackathon (`https://redditgameofday2026.devpost.com/`)
- **Total Prize Pool:** **$35,000 USD** (18 cash winners: `$15,000` Best Daily Game + `$6,000` Best Ported + `10x $1,000` Honorable Mentions + `6x $500` Devvit Helper + `5x $200` Feedback Awards)
- **Deadline:** `2026-12-08`
- **Eligibility & Capital:** `$0` capital, open globally, runs inside Reddit posts via **Devvit Web** (no public Reddit App Review needed during hackathon — private/test upload suffices).

## Core Game Design (`60-Second Daily UTC Signal Relay`)
- Every calendar day (`YYYY-MM-DD UTC`) generates one deterministic, guaranteed-solvable `5x5` SignalGrid circuit via seeded PRNG (`mulberry32`).
- Players rotate conduit tiles (`STRAIGHT`, `ELBOW`, `TEE`) on click/tap to route power from the left-edge **Emitter** `(row 2, col 0)` to the right-edge **Receiver** `(row 2, col 4)` in minimum moves.
- Built-in **Spoiler-Free Reddit Comment Share Card** (`🟩 ⚡ 🟦`) + streak tracker + par score bonus, built cleanly for Devvit Web (`680x520` post frame).

## Roadmap
1. **Phase 1 (Built 01/12/2026):** Pure ES module deterministic puzzle & BFS solver engine (`src/dailyPuzzleEngine.mjs`), playable single-file preview (`web/index.html`), and Node unit tests (`tests/dailyPuzzleEngine.test.mjs`).
2. **Phase 2 (`04/12–08/12`):** Wrap with Devvit Web `devvit.json` + Redis daily leaderboard endpoint, deploy private test subreddit build, record demo video & submit to Devpost by `08/12`.
