import { createServer, getServerPort, context, reddit, redis } from "@devvit/web/server";
import { recordDailyCompletion, getDailyLeaderboard } from "./redditLeaderboardService.mjs";

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body, "utf8"),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

async function createDailyGamePost() {
  const { subredditName } = context;
  if (!subredditName) throw new Error("subredditName missing from Devvit context");
  const todayUtc = new Date().toISOString().slice(0, 10);
  return reddit.submitCustomPost({
    subredditName,
    title: `SignalGrid Daily [${todayUtc}] — 60-Second Tactical Circuit Puzzle`,
    textFallback: {
      text: "Open SignalGrid Daily in the Reddit app or modern browser to solve today's deterministic 5x5 signal circuit puzzle!",
    },
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const { pathname, searchParams } = url;

  try {
    if (req.method === "POST" && pathname === "/internal/on-app-install") {
      const post = await createDailyGamePost();
      return sendJson(res, 200, {
        status: "ok",
        message: `Created initial SignalGrid Daily post ${post.id}`,
      });
    }

    if (req.method === "POST" && pathname === "/internal/menu/post-create") {
      const post = await createDailyGamePost();
      return sendJson(res, 200, {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      });
    }

    if (req.method === "GET" && pathname === "/api/leaderboard") {
      const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);
      const entries = await getDailyLeaderboard(redis, date, 10);
      return sendJson(res, 200, { date, entries });
    }

    if (req.method === "POST" && pathname === "/api/score") {
      const body = await readJsonBody(req);
      const username = (await reddit.getCurrentUsername()) || "anonymous";
      const date = body.date || new Date().toISOString().slice(0, 10);
      const state = await recordDailyCompletion(redis, {
        date,
        username,
        totalScore: Number(body.totalScore || 0),
        moves: Number(body.moves || 0),
        elapsedMs: Number(body.elapsedMs || 0),
      });
      const leaderboard = await getDailyLeaderboard(redis, date, 10);
      return sendJson(res, 200, { username, state, leaderboard });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || String(err) });
  }
});

server.listen(getServerPort(), () => {
  console.log("[SignalGrid Daily] Devvit Web server listening");
});
