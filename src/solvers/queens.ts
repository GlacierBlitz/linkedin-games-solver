export interface QueensBoard {
  n: number;
  // colors[r][c] = region id (string or number); cells in the same region share the id.
  colors: string[][];
}

export type QueensSolution = number[]; // solution[row] = col

export function solveQueens(board: QueensBoard): QueensSolution | null {
  const { n, colors } = board;
  const usedCol = new Array<boolean>(n).fill(false);
  const usedRegion = new Set<string>();
  const placement: number[] = new Array(n).fill(-1);

  function backtrack(row: number): boolean {
    if (row === n) return true;
    for (let col = 0; col < n; col++) {
      if (usedCol[col]) continue;
      const region = colors[row][col];
      if (usedRegion.has(region)) continue;
      // No queen on any of the 4 diagonal neighbors in the previous row.
      if (row > 0) {
        const prev = placement[row - 1];
        if (Math.abs(prev - col) <= 1) continue;
      }
      usedCol[col] = true;
      usedRegion.add(region);
      placement[row] = col;
      if (backtrack(row + 1)) return true;
      usedCol[col] = false;
      usedRegion.delete(region);
      placement[row] = -1;
    }
    return false;
  }

  return backtrack(0) ? [...placement] : null;
}
