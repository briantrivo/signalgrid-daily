import test from "node:test";
import assert from "node:assert/strict";
import {
  InMemoryRedisAdapter,
  previousUtcDay,
  recordDailyCompletion,
  getDailyLeaderboard,
} from "../src/redditLeaderboardService.mjs";

test("previousUtcDay handles month boundary cleanly", () => {
  assert.equal(previousUtcDay("2026-12-01"), "2026-11-30");
  assert.equal(previousUtcDay("2026-12-10"), "2026-12-09");
});

test("recordDailyCompletion increments streak across consecutive days and resets on gap", async () => {
  const redis = new InMemoryRedisAdapter();
  const s1 = await recordDailyCompletion(redis, {
    date: "2026-12-01",
    username: "u_tri",
    totalScore: 1500,
    moves: 8,
    elapsedMs: 14000,
  });
  assert.equal(s1.streakDays, 1);

  const s2 = await recordDailyCompletion(redis, {
    date: "2026-12-02",
    username: "u_tri",
    totalScore: 1750,
    moves: 7,
    elapsedMs: 11000,
  });
  assert.equal(s2.streakDays, 2);
  assert.equal(s2.bestScore, 1750);

  // Gap on Dec 3 -> resets streak on Dec 4
  const s4 = await recordDailyCompletion(redis, {
    date: "2026-12-04",
    username: "u_tri",
    totalScore: 1300,
    moves: 10,
    elapsedMs: 22000,
  });
  assert.equal(s4.streakDays, 1);
  assert.equal(s4.bestScore, 1750);
});

test("getDailyLeaderboard ranks daily Redditors in descending score order", async () => {
  const redis = new InMemoryRedisAdapter();
  await recordDailyCompletion(redis, { date: "2026-12-01", username: "u_alpha", totalScore: 1200, moves: 11, elapsedMs: 25000 });
  await recordDailyCompletion(redis, { date: "2026-12-01", username: "u_beta", totalScore: 1920, moves: 6, elapsedMs: 9000 });
  await recordDailyCompletion(redis, { date: "2026-12-01", username: "u_gamma", totalScore: 1650, moves: 8, elapsedMs: 15000 });

  const top = await getDailyLeaderboard(redis, "2026-12-01", 3);
  assert.deepEqual(
    top.map((x) => x.member),
    ["u_beta", "u_gamma", "u_alpha"]
  );
});
