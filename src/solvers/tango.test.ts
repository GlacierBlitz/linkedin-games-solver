import { describe, it, expect } from "vitest";
import { solveTango, type Grid } from "./tango";

function empty(n: number): Grid {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => null));
}

describe("solveTango", () => {
  it("solves an empty 6x6 with no edges", () => {
    const sol = solveTango({ size: 6, given: empty(6), edges: [] });
    expect(sol).not.toBeNull();
    if (!sol) return;
    // Each row has 3 S and 3 M.
    for (let r = 0; r < 6; r++) {
      const counts = sol[r].reduce((acc, v) => ((acc[v as string] = (acc[v as string] ?? 0) + 1), acc), {} as Record<string, number>);
      expect(counts["S"]).toBe(3);
      expect(counts["M"]).toBe(3);
    }
    // No three in a row.
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c <= 3; c++) {
        const triple = [sol[r][c], sol[r][c + 1], sol[r][c + 2]];
        expect(triple.every((v) => v === triple[0])).toBe(false);
      }
    }
  });
});
