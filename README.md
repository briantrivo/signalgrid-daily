# SignalGrid Daily — 60-Second Daily UTC Signal Relay (Reddit Devvit Web)

Built for **Reddit's Game of the Day Hackathon (`$35,000 USD`)** (`https://redditgameofday2026.devpost.com/`).

## Live Links
- **1080p Narrated Demo Video:** https://youtu.be/sntrqu2WsPs
- **Live Reddit Playtest Post (Devvit Web v0.0.3):** https://www.reddit.com/r/signalgrid_daily_dev/comments/1yavhaa/signalgrid_daily_20261202_60second_tactical/
- **Reddit Devvit App Directory:** https://developers.reddit.com/apps/signalgrid-daily
- **Standalone Web Sandbox (GitHub Pages):** https://briantrivo.github.io/signalgrid-daily/web/index.html

## Quick Verification
```bash
npm test
```
Runs 9 deterministic tests covering puzzle generation across 30 consecutive UTC days, rotation invariance, scoring, Reddit share cards, and Devvit Redis daily streaks & leaderboards (`tests/dailyPuzzleEngine.test.mjs`, `tests/redditLeaderboardService.test.mjs`).

- **Deterministic Daily Puzzle (`generateDailyBoard`):** Every UTC date (`YYYY-MM-DD`) hashes via FNV-1a + `mulberry32` into an identical `5x5` conduit circuit for all Redditors, guaranteed unsolved at start and `100%` solvable.
- **Tactile Controls & Audio:** Mouse click/tap + keyboard `WASD`/Arrows + `Space`/`Enter` with WebAudio triangle-wave synth and `localStorage` daily streak tracking.
- **Spoiler-Free Reddit Comment Card (`formatRedditShareGrid`):** Generates emoji completion cards (`⚡ 🟩 ⬛ 🟢`) ready for post comments.
- **Devvit Web Server (`src/devvitApp.mjs`):** Handles `/internal/on-app-install`, `/internal/menu/post-create`, `/api/leaderboard`, and `/api/score` with Redis sorted sets.
