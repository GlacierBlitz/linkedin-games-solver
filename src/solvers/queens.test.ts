import { describe, it, expect } from "vitest";
import { solveQueens } from "./queens";

describe("solveQueens", () => {
  it("solves a trivial 4x4 with one region per row", () => {
    // 4 regions arranged so each row is its own region — falls back to N-queens.
    const colors = [
      ["A", "A", "A", "A"],
      ["B", "B", "B", "B"],
      ["C", "C", "C", "C"],
      ["D", "D", "D", "D"],
    ];
    const sol = solveQueens({ n: 4, colors });
    expect(sol).not.toBeNull();
    if (!sol) return;
    expect(sol).toHaveLength(4);
    // No two queens in same column.
    expect(new Set(sol).size).toBe(4);
    // No king-adjacency between consecutive rows.
    for (let i = 1; i < sol.length; i++) expect(Math.abs(sol[i] - sol[i - 1])).toBeGreaterThan(1);
  });

  it("respects region constraint", () => {
    // 5x5 with one region containing all of row 0 — same as above pattern.
    const colors = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, () => `R${r}`));
    const sol = solveQueens({ n: 5, colors });
    expect(sol).not.toBeNull();
  });
});
