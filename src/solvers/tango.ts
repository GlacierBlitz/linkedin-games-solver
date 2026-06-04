// Tango: 6x6 grid of suns (S) and moons (M). Constraints:
// - Each row and column has exactly 3 suns and 3 moons.
// - No three of the same kind adjacent in a row or column.
// - Some edges between adjacent cells have "=" (same) or "x" (different).

export type Cell = "S" | "M" | null;
export type Grid = Cell[][];

export interface EdgeConstraint {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  kind: "=" | "x";
}

export interface TangoBoard {
  size: number; // typically 6
  given: Grid;
  edges: EdgeConstraint[];
}

function clone(g: Grid): Grid {
  return g.map((row) => row.slice());
}

function valid(g: Grid, size: number, edges: EdgeConstraint[]): boolean {
  // Three-in-a-row check & row/col counts (partial — allow nulls).
  for (let i = 0; i < size; i++) {
    let rowS = 0, rowM = 0, colS = 0, colM = 0;
    for (let j = 0; j < size; j++) {
      if (g[i][j] === "S") rowS++;
      else if (g[i][j] === "M") rowM++;
      if (g[j][i] === "S") colS++;
      else if (g[j][i] === "M") colM++;
      if (j >= 2) {
        const a = g[i][j - 2], b = g[i][j - 1], c = g[i][j];
        if (a && a === b && b === c) return false;
        const a2 = g[j - 2][i], b2 = g[j - 1][i], c2 = g[j][i];
        if (a2 && a2 === b2 && b2 === c2) return false;
      }
    }
    if (rowS > size / 2 || rowM > size / 2 || colS > size / 2 || colM > size / 2) return false;
  }
  for (const e of edges) {
    const a = g[e.r1][e.c1], b = g[e.r2][e.c2];
    if (a && b) {
      if (e.kind === "=" && a !== b) return false;
      if (e.kind === "x" && a === b) return false;
    }
  }
  return true;
}

export function solveTango(board: TangoBoard): Grid | null {
  const { size, given, edges } = board;
  const g = clone(given);

  function find(): [number, number] | null {
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) if (g[r][c] === null) return [r, c];
    return null;
  }

  function go(): boolean {
    const pos = find();
    if (!pos) return true;
    const [r, c] = pos;
    for (const v of ["S", "M"] as const) {
      g[r][c] = v;
      if (valid(g, size, edges) && go()) return true;
    }
    g[r][c] = null;
    return false;
  }

  return go() ? g : null;
}
