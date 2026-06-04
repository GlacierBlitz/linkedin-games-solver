// Patches: tile the entire grid with axis-aligned rectangles. Each rectangle
// must contain exactly one clue. Clues may specify size, shape, both, or neither.

export type ShapeKind = "square" | "tall" | "wide" | "any";

export interface Clue {
  r: number; // row of the clue cell
  c: number; // col of the clue cell
  size: number | null; // total cell count if known
  shape: ShapeKind; // "any" if not specified
}

export interface PatchesBoard {
  rows: number;
  cols: number;
  clues: Clue[];
}

export interface Rect {
  r: number; // top-left row
  c: number; // top-left col
  h: number; // height (rows)
  w: number; // width (cols)
  clueIdx: number; // index into board.clues
}

function rectMatchesShape(h: number, w: number, shape: ShapeKind): boolean {
  switch (shape) {
    case "square":
      return h === w;
    case "tall":
      return h > w;
    case "wide":
      return w > h;
    case "any":
      return true;
  }
}

function rectContains(rect: { r: number; c: number; h: number; w: number }, r: number, c: number): boolean {
  return r >= rect.r && r < rect.r + rect.h && c >= rect.c && c < rect.c + rect.w;
}

function enumerateRectsForClue(board: PatchesBoard, clueIdx: number): Rect[] {
  const { rows, cols, clues } = board;
  const clue = clues[clueIdx];
  const out: Rect[] = [];

  const targetSizes: number[] = clue.size != null ? [clue.size] : [];
  if (clue.size == null) {
    // Size 1..(rows*cols), but practically bounded. We'll enumerate sizes
    // implicitly through h,w loops.
  }

  const maxH = rows;
  const maxW = cols;
  for (let h = 1; h <= maxH; h++) {
    for (let w = 1; w <= maxW; w++) {
      const size = h * w;
      if (targetSizes.length && !targetSizes.includes(size)) continue;
      if (!rectMatchesShape(h, w, clue.shape)) continue;
      // Top-left corner ranges such that the rectangle covers (clue.r, clue.c)
      // and stays inside the grid.
      const minR = Math.max(0, clue.r - h + 1);
      const maxR = Math.min(rows - h, clue.r);
      const minC = Math.max(0, clue.c - w + 1);
      const maxC = Math.min(cols - w, clue.c);
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const rect = { r, c, h, w };
          // Must not contain any other clue.
          let ok = true;
          for (let k = 0; k < clues.length; k++) {
            if (k === clueIdx) continue;
            if (rectContains(rect, clues[k].r, clues[k].c)) {
              ok = false;
              break;
            }
          }
          if (ok) out.push({ ...rect, clueIdx });
        }
      }
    }
  }
  return out;
}

export function solvePatches(board: PatchesBoard): Rect[] | null {
  const { rows, cols, clues } = board;
  const total = rows * cols;

  // Precompute candidate rectangles per clue.
  const candidates: Rect[][] = clues.map((_, i) => enumerateRectsForClue(board, i));
  for (let i = 0; i < clues.length; i++) {
    if (candidates[i].length === 0) {
      return null; // some clue has no valid placement
    }
  }

  const occupied = new Uint8Array(total);
  const placed: Rect[] = [];

  function rectFits(rect: Rect): boolean {
    for (let dr = 0; dr < rect.h; dr++) {
      for (let dc = 0; dc < rect.w; dc++) {
        const idx = (rect.r + dr) * cols + (rect.c + dc);
        if (occupied[idx]) return false;
      }
    }
    return true;
  }

  function markRect(rect: Rect, mark: number): void {
    for (let dr = 0; dr < rect.h; dr++) {
      for (let dc = 0; dc < rect.w; dc++) {
        occupied[(rect.r + dr) * cols + (rect.c + dc)] = mark;
      }
    }
  }

  function allCellsCovered(): boolean {
    for (let i = 0; i < total; i++) if (!occupied[i]) return false;
    return true;
  }

  const used = new Array(clues.length).fill(false);

  function nextClue(): number {
    // MRV: pick the unused clue with the fewest currently-fitting rectangles.
    let best = -1;
    let bestCount = Infinity;
    for (let i = 0; i < clues.length; i++) {
      if (used[i]) continue;
      let count = 0;
      for (const r of candidates[i]) if (rectFits(r)) count++;
      if (count === 0) return i; // dead end, return immediately
      if (count < bestCount) {
        bestCount = count;
        best = i;
        if (count === 1) return best;
      }
    }
    return best;
  }

  function go(): boolean {
    if (placed.length === clues.length) {
      return allCellsCovered();
    }
    const i = nextClue();
    if (i === -1) return false;
    for (const rect of candidates[i]) {
      if (!rectFits(rect)) continue;
      markRect(rect, 1);
      used[i] = true;
      placed.push(rect);
      if (go()) return true;
      placed.pop();
      used[i] = false;
      markRect(rect, 0);
    }
    return false;
  }

  return go() ? [...placed] : null;
}
