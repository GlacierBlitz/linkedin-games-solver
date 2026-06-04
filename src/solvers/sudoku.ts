// 6x6 sudoku with 2-rows-by-3-cols boxes.
// Grid is 6 rows × 6 cols. Boxes tile the grid as 3 box-rows (each 2 cells tall)
// by 2 box-cols (each 3 cells wide), so 6 boxes total.
// Each row/col/box must contain digits 1..6 exactly once.

export type Cell = number | null; // 1..6 or null for empty
export type Grid = Cell[][];

export interface SudokuBoard {
  size: number; // 6
  boxRows: number; // 2 (rows per box)
  boxCols: number; // 3 (cols per box)
  given: Grid; // size × size, with null for empties
}

function clone(g: Grid): Grid {
  return g.map((row) => row.slice());
}

function boxIndex(r: number, c: number, boxRows: number, boxCols: number): number {
  return Math.floor(r / boxRows) * Math.floor(6 / boxCols) + Math.floor(c / boxCols);
}

function fits(g: Grid, r: number, c: number, v: number, board: SudokuBoard): boolean {
  const { size, boxRows, boxCols } = board;
  for (let i = 0; i < size; i++) {
    if (g[r][i] === v) return false;
    if (g[i][c] === v) return false;
  }
  const br = Math.floor(r / boxRows) * boxRows;
  const bc = Math.floor(c / boxCols) * boxCols;
  for (let dr = 0; dr < boxRows; dr++) {
    for (let dc = 0; dc < boxCols; dc++) {
      if (g[br + dr][bc + dc] === v) return false;
    }
  }
  return true;
}

export function solveSudoku(board: SudokuBoard): Grid | null {
  const { size } = board;
  const g = clone(board.given);

  function find(): [number, number] | null {
    // Find the empty cell with the fewest candidates (MRV heuristic).
    let best: [number, number] | null = null;
    let bestCount = size + 1;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (g[r][c] !== null) continue;
        let count = 0;
        for (let v = 1; v <= size; v++) if (fits(g, r, c, v, board)) count++;
        if (count < bestCount) {
          bestCount = count;
          best = [r, c];
          if (count <= 1) return best;
        }
      }
    }
    return best;
  }

  function go(): boolean {
    const pos = find();
    if (!pos) return true;
    const [r, c] = pos;
    for (let v = 1; v <= size; v++) {
      if (!fits(g, r, c, v, board)) continue;
      g[r][c] = v;
      if (go()) return true;
      g[r][c] = null;
    }
    return false;
  }

  return go() ? g : null;
}

// boxIndex isn't used internally (kept for callers/tests).
void boxIndex;
