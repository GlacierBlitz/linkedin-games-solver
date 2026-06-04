import { $all, waitForSelector } from "../../dom/wait";
import { attachDebugger, detachDebugger, trustedClick, centerOf } from "../../dom/trusted";
import { solveTango as runSolver, type Cell, type EdgeConstraint, type Grid } from "../../solvers/tango";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

function readCellValue(el: HTMLElement): Cell {
  // The cell's inner SVG has aria-label="Sun" or "Moon" when set.
  const svg = el.querySelector("svg[aria-label]");
  const label = svg?.getAttribute("aria-label")?.toLowerCase() ?? "";
  if (label === "sun") return "S";
  if (label === "moon") return "M";
  return null;
}

function isLocked(el: HTMLElement): boolean {
  return el.getAttribute("aria-disabled") === "true";
}

function scrape(): {
  board: { size: number; given: Grid; edges: EdgeConstraint[] };
  cells: HTMLElement[];
  locked: boolean[][];
} {
  const cells = $all<HTMLElement>("[data-cell-idx]");
  if (cells.length === 0) throw new Error("Tango: no cells found");
  cells.sort((a, b) => Number(a.dataset.cellIdx) - Number(b.dataset.cellIdx));
  const size = Math.round(Math.sqrt(cells.length));
  if (size * size !== cells.length) throw new Error(`Tango: ${cells.length} cells, not square`);

  const given: Grid = [];
  const locked: boolean[][] = [];
  const rects: { x: number; y: number }[][] = [];
  for (let r = 0; r < size; r++) {
    given.push([]);
    locked.push([]);
    rects.push([]);
    for (let c = 0; c < size; c++) {
      const el = cells[r * size + c];
      given[r].push(readCellValue(el));
      locked[r].push(isLocked(el));
      const rect = el.getBoundingClientRect();
      rects[r].push({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  }

  // Edges: <svg data-testid="edge-equal"> or "edge-cross". Map each edge to
  // the pair of adjacent cells by its center coordinate.
  const edges: EdgeConstraint[] = [];
  const edgeEls = $all<HTMLElement>('[data-testid^="edge-"]');
  for (const e of edgeEls) {
    const testid = e.dataset.testid ?? "";
    const kind: "=" | "x" | null =
      testid === "edge-equal" ? "=" : testid === "edge-cross" || testid === "edge-different" ? "x" : null;
    if (!kind) continue;
    const r = e.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    // Find the two closest cells to this edge's center.
    let best: [number, number, number, number, number] | null = null; // r1,c1,r2,c2,distSum
    for (let r1 = 0; r1 < size; r1++) {
      for (let c1 = 0; c1 < size; c1++) {
        const neighbors: [number, number][] = [
          [r1, c1 + 1],
          [r1 + 1, c1],
        ];
        for (const [r2, c2] of neighbors) {
          if (r2 >= size || c2 >= size) continue;
          const a = rects[r1][c1];
          const b = rects[r2][c2];
          // The edge should sit between the two cells: midpoint of (a, b) ≈ (ex, ey).
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const d = Math.hypot(mx - ex, my - ey);
          if (!best || d < best[4]) best = [r1, c1, r2, c2, d];
        }
      }
    }
    if (best && best[4] < 30) edges.push({ r1: best[0], c1: best[1], r2: best[2], c2: best[3], kind });
  }
  console.log(`[Tango] scraped ${size}×${size}, ${edges.length} edges, given=`, given);
  return { board: { size, given, edges }, cells, locked };
}

export async function solveTango(): Promise<string> {
  await waitForSelector("[data-cell-idx]", 8000);
  const { board, cells, locked } = scrape();
  const sol = runSolver(board);
  if (!sol) throw new Error("Tango: no solution found");
  const { size, given } = board;
  await attachDebugger();
  try {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const target = sol[r][c];
        if (target === null) continue;
        if (target === given[r][c]) continue;
        if (locked[r][c]) continue; // never click pre-filled cells
        const el = cells[r * size + c];
        // Cycle: empty → sun → moon → empty. Up to 2 clicks to reach a target from empty.
        for (let attempt = 0; attempt < 3; attempt++) {
          if (readCellValue(el) === target) break;
          await trustedClick(centerOf(el));
          await SLEEP(30);
        }
      }
    }
  } finally {
    await detachDebugger();
  }
  return `${size}×${size}`;
}
