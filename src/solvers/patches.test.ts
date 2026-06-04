import { describe, it, expect } from "vitest";
import { solvePatches, type Clue, type PatchesBoard } from "./patches";

function makeBoard(rows: number, cols: number, clues: Clue[]): PatchesBoard {
  return { rows, cols, clues };
}

describe("solvePatches", () => {
  it("solves a trivial 2x2 with one 4-square clue", () => {
    const clues: Clue[] = [{ r: 0, c: 0, size: 4, shape: "square" }];
    const sol = solvePatches(makeBoard(2, 2, clues));
    expect(sol).not.toBeNull();
    expect(sol).toHaveLength(1);
    expect(sol![0]).toMatchObject({ r: 0, c: 0, h: 2, w: 2 });
  });

  it("partitions a 4x4 grid into 4 known squares", () => {
    const clues: Clue[] = [
      { r: 0, c: 0, size: 4, shape: "square" },
      { r: 0, c: 2, size: 4, shape: "square" },
      { r: 2, c: 0, size: 4, shape: "square" },
      { r: 2, c: 2, size: 4, shape: "square" },
    ];
    const sol = solvePatches(makeBoard(4, 4, clues));
    expect(sol).not.toBeNull();
    expect(sol).toHaveLength(4);
    // Every cell covered, no overlaps.
    const cover = new Set<number>();
    for (const r of sol!) {
      for (let dr = 0; dr < r.h; dr++) {
        for (let dc = 0; dc < r.w; dc++) {
          const k = (r.r + dr) * 4 + (r.c + dc);
          expect(cover.has(k)).toBe(false);
          cover.add(k);
        }
      }
    }
    expect(cover.size).toBe(16);
  });

  it("respects wide vs tall shape clues", () => {
    // 2x4 grid: one wide rectangle covering everything (size=8, wide).
    const clues: Clue[] = [{ r: 0, c: 0, size: 8, shape: "wide" }];
    const sol = solvePatches(makeBoard(2, 4, clues));
    expect(sol).not.toBeNull();
    expect(sol![0]).toMatchObject({ h: 2, w: 4 });
  });

  it("returns null when no valid tiling exists", () => {
    // A 3x3 grid with one 4-size square clue — impossible.
    const clues: Clue[] = [{ r: 1, c: 1, size: 4, shape: "square" }];
    expect(solvePatches(makeBoard(3, 3, clues))).toBeNull();
  });

  it("handles a clue with unknown size (any rectangle)", () => {
    // 2x3 with one clue at (0,0) of unknown size+shape — should cover the whole grid.
    const clues: Clue[] = [{ r: 0, c: 0, size: null, shape: "any" }];
    const sol = solvePatches(makeBoard(2, 3, clues));
    expect(sol).not.toBeNull();
    expect(sol![0]).toMatchObject({ r: 0, c: 0, h: 2, w: 3 });
  });
});
