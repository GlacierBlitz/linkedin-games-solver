import { describe, it, expect } from "vitest";
import { solveZip, cellIdx } from "./zip";

describe("solveZip", () => {
  it("solves a 3x3 with waypoints at corners 1..4", () => {
    const cols = 3;
    const rows = 3;
    const numbers = new Map<number, number>([
      [cellIdx(0, 0, cols), 1],
      [cellIdx(0, 2, cols), 2],
      [cellIdx(2, 2, cols), 3],
      [cellIdx(2, 0, cols), 4],
    ]);
    const path = solveZip({ rows, cols, numbers, walls: new Set() });
    expect(path).not.toBeNull();
    if (!path) return;
    expect(path).toHaveLength(9);
    expect(path[0]).toBe(cellIdx(0, 0, cols));
    expect(path[path.length - 1]).toBe(cellIdx(2, 0, cols));
    expect(new Set(path).size).toBe(9);
  });

  it("returns null when unsolvable due to walls", () => {
    const cols = 2, rows = 2;
    const numbers = new Map([
      [0, 1],
      [3, 2],
    ]);
    // Wall off everything from cell 0 except trivial.
    const walls = new Set(["0-1", "0-2", "1-3", "2-3"]);
    const path = solveZip({ rows, cols, numbers, walls });
    expect(path).toBeNull();
  });
});
