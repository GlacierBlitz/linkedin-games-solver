import { $all, waitForSelector } from "../../dom/wait";
import { attachDebugger, detachDebugger, trustedClick, centerOf } from "../../dom/trusted";
import { solveQueens as runSolver, type QueensBoard } from "../../solvers/queens";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseAria(el: HTMLElement): { region: string; state: "empty" | "x" | "queen" } {
  const aria = el.getAttribute("aria-label") ?? "";
  const lower = aria.toLowerCase();
  // Region: text between "color " and the next comma.
  const m = aria.match(/color\s+([^,]+)/i);
  const region = (m?.[1] ?? "").trim();

  let state: "empty" | "x" | "queen" = "empty";
  if (lower.startsWith("queen") || lower.includes("queen cell") || lower.includes("with queen")) {
    state = "queen";
  } else if (lower.startsWith("cross") || lower.includes("crossed") || lower.includes("with x") || lower.includes("marked")) {
    state = "x";
  } else if (lower.startsWith("empty")) {
    state = "empty";
  } else if (el.querySelector('[class*="queen" i], svg[aria-label*="queen" i], [data-state="queen"]')) {
    state = "queen";
  } else if (el.querySelector('[class*="cross" i], [data-state="x"], [data-state="cross"]')) {
    state = "x";
  }
  return { region, state };
}

function scrape(): { board: QueensBoard; cells: HTMLElement[] } {
  const cellEls = $all<HTMLElement>("[data-cell-idx]");
  if (cellEls.length === 0) throw new Error("No Queens cells found (selector drift?)");
  const n = Math.round(Math.sqrt(cellEls.length));
  if (n * n !== cellEls.length) throw new Error(`Cell count ${cellEls.length} is not a square`);

  cellEls.sort((a, b) => Number(a.dataset.cellIdx) - Number(b.dataset.cellIdx));

  const colors: string[][] = [];
  const regionsSeen = new Set<string>();
  for (let r = 0; r < n; r++) {
    colors.push([]);
    for (let c = 0; c < n; c++) {
      const el = cellEls[r * n + c];
      const { region } = parseAria(el);
      const key = region || `bg:${getComputedStyle(el).backgroundColor}`;
      colors[r].push(key);
      regionsSeen.add(key);
    }
  }
  console.log(`[Queens] scraped ${n}×${n}, regions:`, [...regionsSeen]);
  if (regionsSeen.size !== n) {
    console.warn(`[Queens] expected ${n} regions, found ${regionsSeen.size}`);
  }
  return { board: { n, colors }, cells: cellEls };
}

export async function solveQueens(): Promise<string> {
  await waitForSelector("[data-cell-idx]", 8000);
  const { board, cells } = scrape();
  const solution = runSolver(board);
  if (!solution) throw new Error(`Queens: no solution found (${board.n} regions, check console log)`);

  const n = board.n;
  console.log("[Queens] solution:", solution);
  await attachDebugger();
  try {
    for (let r = 0; r < n; r++) {
      const c = solution[r];
      const el = cells[r * n + c];
      for (let attempt = 0; attempt < 4; attempt++) {
        const before = parseAria(el);
        if (before.state === "queen") break;
        await trustedClick(centerOf(el));
        await SLEEP(150);
        const after = parseAria(el);
        console.log(`[Queens] r${r}c${c} attempt${attempt} ${before.state} → ${after.state}`);
        if (after.state === before.state) {
          // No progress — likely the click didn't register. Bail with a useful error.
          if (attempt === 3) throw new Error(`r${r}c${c} stuck on ${after.state}`);
        }
      }
    }
  } finally {
    await detachDebugger();
  }
  return `${n}×${n}`;
}
