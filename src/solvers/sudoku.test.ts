import { describe, it, expect } from "vitest";
import { solveSudoku, type Grid } from "./sudoku";

const N = null;

describe("solveSudoku 6x6 (2x3 boxes)", () => {
  it("solves an easy puzzle", () => {
    const given: Grid = [
      [1, 2, 3, 4, 5, 6],
      [4, 5, 6, 1, 2, 3],
      [2, 3, 4, 5, 6, 1],
      [5, 6, 1, 2, 3, 4],
      [3, 4, 5, 6, 1, 2],
      [6, 1, 2, 3, 4, 5],
    ];
    const sol = solveSudoku({ size: 6, boxRows: 2, boxCols: 3, given });
    expect(sol).not.toBeNull();
    expect(sol).toEqual(given);
  });

  it("fills empties to a valid solution", () => {
    const given: Grid = [
      [1, N, 3, N, 5, N],
      [N, 5, N, 1, N, 3],
      [N, 3, N, 5, N, 1],
      [5, N, 1, N, 3, N],
      [3, N, 5, N, 1, N],
      [N, 1, N, 3, N, 5],
    ];
    const sol = solveSudoku({ size: 6, boxRows: 2, boxCols: 3, given });
    expect(sol).not.toBeNull();
    if (!sol) return;
    // Each row has digits 1-6 exactly once.
    for (let r = 0; r < 6; r++) expect(new Set(sol[r]).size).toBe(6);
    // Each column has 1-6 exactly once.
    for (let c = 0; c < 6; c++) {
      const col = sol.map((row) => row[c]);
      expect(new Set(col).size).toBe(6);
    }
    // Each 2x3 box has 1-6 exactly once.
    for (let br = 0; br < 6; br += 2) {
      for (let bc = 0; bc < 6; bc += 3) {
        const box: number[] = [];
        for (let dr = 0; dr < 2; dr++) {
          for (let dc = 0; dc < 3; dc++) box.push(sol[br + dr][bc + dc] as number);
        }
        expect(new Set(box).size).toBe(6);
      }
    }
    // All given values preserved.
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if (given[r][c] !== null) expect(sol[r][c]).toBe(given[r][c]);
      }
    }
  });

  it("returns null for contradictory puzzles", () => {
    const given: Grid = [
      [1, 1, N, N, N, N],
      [N, N, N, N, N, N],
      [N, N, N, N, N, N],
      [N, N, N, N, N, N],
      [N, N, N, N, N, N],
      [N, N, N, N, N, N],
    ];
    expect(solveSudoku({ size: 6, boxRows: 2, boxCols: 3, given })).toBeNull();
  });
});
