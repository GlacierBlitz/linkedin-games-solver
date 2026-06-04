import { $all, waitForSelector } from "../../dom/wait";
import { attachDebugger, detachDebugger, trustedDrag, centerOf } from "../../dom/trusted";
import { solvePatches, type Clue, type ShapeKind } from "../../solvers/patches";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

function detectShape(el: HTMLElement): ShapeKind {
  const constraint = el.querySelector<HTMLElement>("[data-shape]");
  const v = constraint?.getAttribute("data-shape") ?? "";
  if (v.endsWith("SQUARE")) return "square";
  if (v.endsWith("VERTICAL_RECT")) return "tall";
  if (v.endsWith("HORIZONTAL_RECT")) return "wide";
  return "any";
}

function detectSize(el: HTMLElement): number | null {
  // The size is in a span with data-testid="patches-clue-number-N".
  const span = el.querySelector<HTMLElement>('[data-testid^="patches-clue-number"]');
  const text = span?.textContent?.trim() ?? "";
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function isClueCell(el: HTMLElement): boolean {
  // Clue cells have `clue` in their aria-label (e.g. "Row 3, column 4, wide
  // rectangle clue, 12 cells") or contain a [data-shape] child.
  const aria = el.getAttribute("aria-label") ?? "";
  if (/\bclue\b/i.test(aria)) return true;
  if (el.querySelector("[data-shape]")) return true;
  return false;
}

function scrape(): {
  rows: number;
  cols: number;
  clues: Clue[];
  cells: HTMLElement[];
} {
  const cells = $all<HTMLElement>("[data-cell-idx]");
  if (cells.length === 0) throw new Error("Patches: no cells found");
  cells.sort((a, b) => Number(a.dataset.cellIdx) - Number(b.dataset.cellIdx));

  // Determine grid dimensions by reading cell positions.
  const firstRect = cells[0].getBoundingClientRect();
  let cols = 1;
  for (let i = 1; i < cells.length; i++) {
    const r = cells[i].getBoundingClientRect();
    if (Math.abs(r.top - firstRect.top) > 5) break;
    cols++;
  }
  const rows = Math.ceil(cells.length / cols);

  const clues: Clue[] = [];
  for (let i = 0; i < cells.length; i++) {
    const el = cells[i];
    if (!isClueCell(el)) continue;
    const r = Math.floor(i / cols);
    const c = i % cols;
    clues.push({ r, c, size: detectSize(el), shape: detectShape(el) });
  }
  console.log(`[Patches] scraped ${rows}×${cols}, ${clues.length} clues:`, clues);
  return { rows, cols, clues, cells };
}

export async function solvePatchesGame(): Promise<string> {
  await waitForSelector("[data-cell-idx]", 8000);
  const { rows, cols, clues, cells } = scrape();
  const rects = solvePatches({ rows, cols, clues });
  if (!rects) throw new Error("Patches: no tiling found");
  console.log(`[Patches] solution:`, rects);

  await attachDebugger();
  try {
    for (const rect of rects) {
      // Drag from clue cell to the diagonally opposite corner of the rectangle.
      // The clue cell is somewhere inside the rect; start the drag at the
      // clue's cell center so the game registers the drag as belonging to it.
      const clue = clues[rect.clueIdx];
      const startIdx = clue.r * cols + clue.c;
      // Pick the corner of the rect furthest from the clue to ensure the drag
      // sweeps every cell.
      const corners = [
        { r: rect.r, c: rect.c },
        { r: rect.r, c: rect.c + rect.w - 1 },
        { r: rect.r + rect.h - 1, c: rect.c },
        { r: rect.r + rect.h - 1, c: rect.c + rect.w - 1 },
      ];
      let farCorner = corners[0];
      let bestDist = -1;
      for (const corner of corners) {
        const d = Math.abs(corner.r - clue.r) + Math.abs(corner.c - clue.c);
        if (d > bestDist) {
          bestDist = d;
          farCorner = corner;
        }
      }
      const endIdx = farCorner.r * cols + farCorner.c;
      // Build a path: start at clue cell, then walk through every cell in
      // the rect to make sure the drag covers everything. Snake row-by-row
      // from clue to far corner.
      const path: { x: number; y: number }[] = [];
      path.push(centerOf(cells[startIdx]));
      // Walk from clue to far corner via rectangle cells.
      const rowOrder: number[] = [];
      if (farCorner.r >= clue.r) {
        for (let r = clue.r; r <= rect.r + rect.h - 1; r++) rowOrder.push(r);
        for (let r = clue.r - 1; r >= rect.r; r--) rowOrder.push(r);
      } else {
        for (let r = clue.r; r >= rect.r; r--) rowOrder.push(r);
        for (let r = clue.r + 1; r <= rect.r + rect.h - 1; r++) rowOrder.push(r);
      }
      for (const r of rowOrder) {
        // Sweep left-to-right or right-to-left depending on cur col direction.
        const cols0 = rect.c;
        const colsN = rect.c + rect.w - 1;
        const lr = (r - rect.r) % 2 === 0;
        const seq = lr
          ? Array.from({ length: rect.w }, (_, k) => cols0 + k)
          : Array.from({ length: rect.w }, (_, k) => colsN - k);
        for (const c of seq) {
          const idx = r * cols + c;
          path.push(centerOf(cells[idx]));
        }
      }
      // Ensure last point is the far corner.
      path.push(centerOf(cells[endIdx]));
      await trustedDrag(path, { slow: true });
      await SLEEP(250);
    }
  } finally {
    await detachDebugger();
  }
  return `${rects.length} rects`;
}
