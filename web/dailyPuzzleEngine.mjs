/**
 * SignalGrid Daily — Deterministic UTC Daily 5x5 Signal Relay Engine
 * Pure ES Module for Reddit Devvit Web + standalone browser preview.
 */

export const GRID_SIZE = 5;
export const START_POS = { row: 2, col: 0 };
export const END_POS = { row: 2, col: 4 };

// Bitmask directions: N=1, E=2, S=4, W=8
export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

const DIRS = [
  { bit: DIR_N, opp: DIR_S, dr: -1, dc: 0 },
  { bit: DIR_E, opp: DIR_W, dr: 0, dc: 1 },
  { bit: DIR_S, opp: DIR_N, dr: 1, dc: 0 },
  { bit: DIR_W, opp: DIR_E, dr: 0, dc: -1 },
];

/**
 * Rotate a 4-bit direction mask 90 degrees clockwise `steps` times.
 * N(1)->E(2)->S(4)->W(8)->N(1)
 * @param {number} mask
 * @param {number} steps
 * @returns {number}
 */
export function rotateMask(mask, steps = 1) {
  let out = mask & 0b1111;
  const k = ((steps % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    let next = 0;
    if (out & DIR_N) next |= DIR_E;
    if (out & DIR_E) next |= DIR_S;
    if (out & DIR_S) next |= DIR_W;
    if (out & DIR_W) next |= DIR_N;
    out = next;
  }
  return out;
}

function hashDateSeed(dateStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function maskKind(mask) {
  const bits = [DIR_N, DIR_E, DIR_S, DIR_W].filter((b) => mask & b).length;
  if (bits === 4) return "CROSS";
  if (bits === 3) return "TEE";
  if (mask === (DIR_N | DIR_S) || mask === (DIR_E | DIR_W)) return "STRAIGHT";
  return "ELBOW";
}

/**
 * Build a deterministic simple path from (2,0) to (2,4) with meandering depth.
 */
function buildSolvedMasks(rng) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const visited = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
    const path = [{ row: START_POS.row, col: START_POS.col }];
    visited[START_POS.row][START_POS.col] = true;

    const dfs = (r, c) => {
      if (r === END_POS.row && c === END_POS.col) {
        return path.length >= 7;
      }
      const candidates = [];
      for (const d of DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && !visited[nr][nc]) {
          // Prefer non-trivial paths before reaching col 4
          if (nr === END_POS.row && nc === END_POS.col && path.length < 6) continue;
          candidates.push({ nr, nc, score: rng() + (nc > c ? 0.15 : 0) });
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      for (const cand of candidates) {
        visited[cand.nr][cand.nc] = true;
        path.push({ row: cand.nr, col: cand.nc });
        if (dfs(cand.nr, cand.nc)) return true;
        path.pop();
        visited[cand.nr][cand.nc] = false;
      }
      return false;
    };

    if (!dfs(START_POS.row, START_POS.col)) continue;

    const masks = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));
    // External anchor ports on emitter (W) and receiver (E)
    masks[START_POS.row][START_POS.col] |= DIR_W;
    masks[END_POS.row][END_POS.col] |= DIR_E;

    for (let i = 0; i < path.length - 1; i++) {
      const cur = path[i];
      const nxt = path[i + 1];
      for (const d of DIRS) {
        if (cur.row + d.dr === nxt.row && cur.col + d.dc === nxt.col) {
          masks[cur.row][cur.col] |= d.bit;
          masks[nxt.row][nxt.col] |= d.opp;
        }
      }
    }

    // Fill off-path decoy tiles + occasional TEE branch on path so puzzles are engaging
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (masks[r][c] === 0) {
          const decoys = [DIR_N | DIR_S, DIR_E | DIR_W, DIR_N | DIR_E, DIR_E | DIR_S, DIR_N | DIR_E | DIR_S];
          masks[r][c] = decoys[Math.floor(rng() * decoys.length)];
        } else if (rng() < 0.25) {
          // Safe to add a 3rd port (TEE) without breaking the path
          for (const d of DIRS) {
            if (!(masks[r][c] & d.bit)) {
              masks[r][c] |= d.bit;
              break;
            }
          }
        }
      }
    }

    return { masks, path };
  }
  throw new Error("Failed to synthesize solvable daily circuit");
}

/**
 * Generate a deterministic daily puzzle for `YYYY-MM-DD`.
 * @param {string} dateStr
 * @returns {object}
 */
export function generateDailyBoard(dateStr = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid UTC date string: ${dateStr}`);
  }
  const rng = mulberry32(hashDateSeed(`signalgrid:${dateStr}`));
  const { masks, path } = buildSolvedMasks(rng);

  let parMoves = 0;
  const cells = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const rowCells = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      const solvedMask = masks[r][c];
      const kind = maskKind(solvedMask);
      const isEndpoint =
        (r === START_POS.row && c === START_POS.col) ||
        (r === END_POS.row && c === END_POS.col);
      // Endpoints stay locked cleanly? Actually rotating path tiles (even endpoints) adds fun,
      // but locking emitter/receiver makes UX crystal-clear for 60s daily casual Reddit players!
      let rot = 0;
      const isOnPath = path.some((p) => p.row === r && p.col === c);
      if (!isEndpoint) {
        const mod = kind === "STRAIGHT" ? 2 : 4;
        rot = isOnPath ? 1 + Math.floor(rng() * (mod - 1)) : Math.floor(rng() * mod);
        // If rotated away from solved orientation, minimum clicks back to solved = (mod - rot) % mod
        if (isOnPath) {
          const backClicks = (mod - (rot % mod)) % mod;
          parMoves += backClicks;
        }
      }
      const currentMask = rotateMask(solvedMask, rot);
      rowCells.push({
        row: r,
        col: c,
        kind,
        locked: isEndpoint,
        solvedMask,
        mask: currentMask,
        rotations: rot,
      });
    }
    cells.push(rowCells);
  }

  // Guarantee puzzle is not accidentally pre-solved after scrambling
  let status = evaluateBoard(cells);
  if (status.solved) {
    // Rotate the 2nd path cell by 90 deg clockwise to enforce an unsolved initial state
    const mid = path[1];
    cells[mid.row][mid.col].mask = rotateMask(cells[mid.row][mid.col].mask, 1);
    parMoves += 3;
    status = evaluateBoard(cells);
  }

  return {
    date: dateStr,
    size: GRID_SIZE,
    parMoves: Math.max(4, parMoves),
    start: { ...START_POS },
    end: { ...END_POS },
    cells,
    initialStatus: status,
  };
}

/**
 * Rotate a non-locked cell 90 degrees clockwise in-place (immutable clone option).
 */
export function rotateTile(board, row, col) {
  const cell = board.cells?.[row]?.[col];
  if (!cell) throw new Error(`Out of bounds tile (${row}, ${col})`);
  if (cell.locked) return { rotated: false, status: evaluateBoard(board.cells) };
  cell.mask = rotateMask(cell.mask, 1);
  cell.rotations = (cell.rotations + 1) % 4;
  return { rotated: true, status: evaluateBoard(board.cells) };
}

/**
 * Evaluate live BFS connectivity from Emitter (2,0) across reciprocal ports.
 * @param {Array<Array<{mask: number}>>} cells
 */
export function evaluateBoard(cells) {
  const energized = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  const queue = [{ row: START_POS.row, col: START_POS.col }];
  // Emitter must expose West anchor port cleanly (or internal power source at (2,0))
  energized[START_POS.row][START_POS.col] = true;

  let poweredCount = 1;
  while (queue.length > 0) {
    const { row, col } = queue.shift();
    const curMask = cells[row][col].mask;
    for (const d of DIRS) {
      if (!(curMask & d.bit)) continue;
      const nr = row + d.dr;
      const nc = col + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      if (energized[nr][nc]) continue;
      if (cells[nr][nc].mask & d.opp) {
        energized[nr][nc] = true;
        poweredCount++;
        queue.push({ row: nr, col: nc });
      }
    }
  }

  const endMask = cells[END_POS.row][END_POS.col].mask;
  const solved = energized[END_POS.row][END_POS.col] && Boolean(endMask & DIR_E);

  return {
    solved,
    poweredCount,
    energized,
  };
}

/**
 * Score an attempted daily run cleanly for Reddit leaderboard ranking.
 */
export function scoreAttempt({ solved, moves, elapsedMs, parMoves, streakDays = 1 }) {
  if (!solved) {
    return { totalScore: 0, rankTier: "OFFLINE", efficiencyBonus: 0, speedBonus: 0, streakBonus: 0 };
  }
  const base = 1000;
  const efficiencyBonus = Math.max(0, (parMoves - moves) * 40 + (moves <= parMoves ? 250 : 0));
  const seconds = Math.max(1, Math.round(elapsedMs / 1000));
  const speedBonus = Math.max(0, (60 - seconds) * 15);
  const streakBonus = Math.min(350, Math.max(0, streakDays - 1) * 50);
  const totalScore = base + efficiencyBonus + speedBonus + streakBonus;

  let rankTier = "CIRCUIT_ROOKIE";
  if (totalScore >= 1900) rankTier = "OVERCLOCK_LEGEND";
  else if (totalScore >= 1450) rankTier = "SIGNAL_ARCHITECT";
  else if (totalScore >= 1150) rankTier = "RELAY_RUNNER";

  return { totalScore, rankTier, efficiencyBonus, speedBonus, streakBonus };
}

/**
 * Format spoiler-free emoji comment string ready for Reddit post comments.
 */
export function formatRedditShareGrid({ date, cells, status, moves, elapsedMs, score }) {
  const sec = (elapsedMs / 1000).toFixed(1);
  const rows = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    let line = "";
    for (let c = 0; c < GRID_SIZE; c++) {
      if (r === START_POS.row && c === START_POS.col) line += "⚡";
      else if (r === END_POS.row && c === END_POS.col) line += status.solved ? "🟢" : "🔴";
      else line += status.energized[r][c] ? "🟩" : "⬛";
    }
    rows.push(line);
  }
  return [
    `SignalGrid Daily · ${date}`,
    `${status.solved ? "SOLVED" : "DNF"} in ${moves} moves (${sec}s) · Score: ${score.totalScore} [${score.rankTier}]`,
    "",
    ...rows,
  ].join("\n");
}
