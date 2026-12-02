/**
 * SignalGrid Daily — Devvit Redis Streak & Subreddit Leaderboard Service
 * Uses an abstract Redis-like key-value adapter (compatible with Devvit `context.redis`
 * and an in-memory deterministic fallback for automated tests & offline preview).
 */

export class InMemoryRedisAdapter {
  constructor() {
    this.kv = new Map();
    this.zsets = new Map();
  }

  async get(key) {
    return this.kv.has(key) ? this.kv.get(key) : null;
  }

  async set(key, value) {
    this.kv.set(key, String(value));
  }

  async zAdd(key, memberObj) {
    if (!this.zsets.has(key)) this.zsets.set(key, new Map());
    this.zsets.get(key).set(memberObj.member, Number(memberObj.score));
  }

  async zRange(key, start = 0, stop = 9, options = {}) {
    const entries = [...(this.zsets.get(key)?.entries() || [])].map(([member, score]) => ({
      member,
      score,
    }));
    entries.sort((a, b) => (options.by === "score" && options.reverse ? b.score - a.score : b.score - a.score));
    return entries.slice(start, stop + 1);
  }
}

export function previousUtcDay(dateStr) {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

/**
 * Record a user's daily completion, update consecutive UTC day streak, and rank in daily ZSET.
 */
export async function recordDailyCompletion(redis, { date, username, totalScore, moves, elapsedMs }) {
  if (!username) throw new Error("username is required");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("invalid UTC date");

  const streakKey = `sg:streak:${username}`;
  const rawState = await redis.get(streakKey);
  const prev = rawState ? JSON.parse(rawState) : { streakDays: 0, lastDate: null, bestScore: 0 };

  let streakDays = prev.streakDays || 0;
  if (prev.lastDate === date) {
    // Replaying same day keeps current streak unchanged
    streakDays = Math.max(1, streakDays);
  } else if (prev.lastDate === previousUtcDay(date)) {
    streakDays += 1;
  } else {
    streakDays = 1;
  }

  const bestScore = Math.max(Number(prev.bestScore || 0), Number(totalScore || 0));
  const nextState = { streakDays, lastDate: date, bestScore };
  await redis.set(streakKey, JSON.stringify(nextState));

  const lbKey = `sg:lb:${date}`;
  await redis.zAdd(lbKey, { member: username, score: Number(totalScore || 0) });

  const metaKey = `sg:run:${date}:${username}`;
  await redis.set(metaKey, JSON.stringify({ moves, elapsedMs, totalScore, streakDays }));

  return nextState;
}

export async function getDailyLeaderboard(redis, date, limit = 10) {
  const lbKey = `sg:lb:${date}`;
  return redis.zRange(lbKey, 0, Math.max(0, limit - 1), { by: "score", reverse: true });
}
