import { $all, waitForSelector } from "../../dom/wait";
import { attachDebugger, detachDebugger, trustedClick, trustedType, centerOf } from "../../dom/trusted";
import { solveSudoku, type Grid } from "../../solvers/sudoku";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

function readDigit(el: HTMLElement): number | null {
  // Try aria-label first ("Cell with value 3", "Empty cell"), then text content.
  const aria = el.getAttribute("aria-label") ?? "";
  const ariaMatch = aria.match(/\b([1-6])\b/);
  if (ariaMatch) return Number(ariaMatch[1]);
  const text = el.textContent?.trim() ?? "";
  if (/^[1-6]$/.test(text)) return Number(text);
  return null;
}

function isPrefilled(el: HTMLElement): boolean {
  // LinkedIn typically marks given cells as disabled or with a class containing
  // "prefilled" / "given" / "locked". Aria-disabled is also a reliable signal.
  if (el.getAttribute("aria-disabled") === "true") return true;
  const cls = el.className.toString();
  return /prefilled|given|locked|fixed/i.test(cls);
}

function scrape(): { board: { size: number; boxRows: number; boxCols: number; given: Grid }; cells: HTMLElement[] } {
  const cells = $all<HTMLElement>("[data-cell-idx]");
  if (cells.length === 0) throw new Error("Sudoku: no cells found");
  const size = Math.round(Math.sqrt(cells.length));
  if (size * size !== cells.length) throw new Error(`Sudoku: ${cells.length} cells, not square`);
  cells.sort((a, b) => Number(a.dataset.cellIdx) - Number(b.dataset.cellIdx));

  const given: Grid = [];
  for (let r = 0; r < size; r++) {
    given.push([]);
    for (let c = 0; c < size; c++) {
      given[r].push(readDigit(cells[r * size + c]));
    }
  }

  // 6x6 → 2x3 boxes. If LinkedIn ever ships a 9x9 here we'd flip to 3x3.
  const boxRows = size === 6 ? 2 : 3;
  const boxCols = size === 6 ? 3 : 3;
  console.log(`[Sudoku] scraped ${size}×${size}, ${boxRows}×${boxCols} boxes, given=`, given);
  return { board: { size, boxRows, boxCols, given }, cells };
}

export async function solveSudokuGame(): Promise<string> {
  await waitForSelector("[data-cell-idx]", 8000);
  const { board, cells } = scrape();
  const sol = solveSudoku(board);
  if (!sol) throw new Error("Sudoku: no solution found");

  const { size, given } = board;
  await attachDebugger();
  try {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const target = sol[r][c];
        if (target === null) continue;
        if (given[r][c] !== null) continue; // skip pre-filled
        const el = cells[r * size + c];
        if (isPrefilled(el)) continue;
        if (readDigit(el) === target) continue;

        await trustedClick(centerOf(el));
        await SLEEP(40);
        await trustedType(String(target));
        await SLEEP(40);
      }
    }
  } finally {
    await detachDebugger();
  }
  return `${size}×${size}`;
}
