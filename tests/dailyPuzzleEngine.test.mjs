import test from "node:test";
import assert from "node:assert/strict";
import {
  generateDailyBoard,
  rotateTile,
  evaluateBoard,
  scoreAttempt,
  formatRedditShareGrid,
  rotateMask,
  DIR_N,
  DIR_E,
} from "../src/dailyPuzzleEngine.mjs";

test("rotateMask rotates N -> E clockwise accurately", () => {
  assert.equal(rotateMask(DIR_N, 1), DIR_E);
  assert.equal(rotateMask(DIR_N, 4), DIR_N);
});

test("generateDailyBoard is 100% deterministic for same UTC date and differs across dates", () => {
  const a1 = generateDailyBoard("2026-12-01");
  const a2 = generateDailyBoard("2026-12-01");
  const b = generateDailyBoard("2026-12-02");

  assert.equal(a1.parMoves, a2.parMoves);
  assert.deepEqual(
    a1.cells.map((r) => r.map((c) => c.mask)),
    a2.cells.map((r) => r.map((c) => c.mask))
  );
  assert.notDeepEqual(
    a1.cells.map((r) => r.map((c) => c.mask)),
    b.cells.map((r) => r.map((c) => c.mask))
  );
});

test("daily puzzles across 30 consecutive days start unsolved and solve cleanly from solvedMask", () => {
  for (let day = 1; day <= 30; day++) {
    const dateStr = `2026-12-${String(day).padStart(2, "0")}`;
    const board = generateDailyBoard(dateStr);
    assert.equal(board.initialStatus.solved, false, `${dateStr} started already solved`);

    // Restore solved orientations using clockwise rotations
    let moves = 0;
    for (let r = 0; r < board.size; r++) {
      for (let c = 0; c < board.size; c++) {
        const cell = board.cells[r][c];
        if (cell.locked) continue;
        let guard = 0;
        while (cell.mask !== cell.solvedMask && guard < 4) {
          rotateTile(board, r, c);
          moves++;
          guard++;
        }
        assert.equal(cell.mask, cell.solvedMask);
      }
    }
    const finalStatus = evaluateBoard(board.cells);
    assert.equal(finalStatus.solved, true, `${dateStr} did not solve when restored`);
    assert.ok(moves > 0);
  }
});

test("endpoints cannot be rotated by player moves", () => {
  const board = generateDailyBoard("2026-12-05");
  const resStart = rotateTile(board, 2, 0);
  const resEnd = rotateTile(board, 2, 4);
  assert.equal(resStart.rotated, false);
  assert.equal(resEnd.rotated, false);
});

test("scoreAttempt and formatRedditShareGrid produce valid Reddit comment card", () => {
  const board = generateDailyBoard("2026-12-01");
  for (let r = 0; r < board.size; r++) {
    for (let c = 0; c < board.size; c++) {
      board.cells[r][c].mask = board.cells[r][c].solvedMask;
    }
  }
  const status = evaluateBoard(board.cells);
  const score = scoreAttempt({
    solved: status.solved,
    moves: board.parMoves,
    elapsedMs: 18500,
    parMoves: board.parMoves,
    streakDays: 3,
  });
  assert.ok(score.totalScore >= 1450);
  const text = formatRedditShareGrid({
    date: "2026-12-01",
    cells: board.cells,
    status,
    moves: board.parMoves,
    elapsedMs: 18500,
    score,
  });
  assert.match(text, /SignalGrid Daily · 2026-12-01/);
  assert.match(text, /SOLVED/);
  assert.match(text, /⚡/);
  assert.match(text, /🟢/);
});

test("handles unsolved attempts and invalid UTC date inputs defensively", () => {
  const zeroScore = scoreAttempt({
    solved: false,
    moves: 14,
    elapsedMs: 60000,
    parMoves: 8,
    streakDays: 5,
  });
  assert.equal(zeroScore.totalScore, 0);
  assert.equal(zeroScore.rankTier, "OFFLINE");
  assert.throws(() => generateDailyBoard("12-01-2026"), /Invalid UTC date string/);
});
