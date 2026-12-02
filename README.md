# SignalGrid Daily — 60-Second Daily UTC Signal Relay (Reddit Devvit Web)

Built for **Reddit's Game of the Day Hackathon (`$35,000 USD`)** (`https://redditgameofday2026.devpost.com/`).

## Quick Verification
```bash
node --test tests/dailyPuzzleEngine.test.mjs
```
- **Deterministic Daily Puzzle (`generateDailyBoard`):** Every UTC date (`YYYY-MM-DD`) hashes via FNV-1a + `mulberry32` into an identical `5x5` conduit circuit for all Redditors, guaranteed unsolved at start and `100%` solvable.
- **Spoiler-Free Reddit Comment Card (`formatRedditShareGrid`):** Generates emoji completion cards (`⚡ 🟩 ⬛ 🟢`) ready for post comments.
- **Standalone Devvit Web Preview:** Open [web/index.html](web/index.html) over any local HTTP server (`npx serve .` or `python -m http.server`).
