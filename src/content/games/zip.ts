import { $all, waitForSelector } from "../../dom/wait";
import { attachDebugger, detachDebugger, trustedDrag, centerOf } from "../../dom/trusted";
import { solveZip as runSolver } from "../../solvers/zip";
import type { ExtractFiberRequest, ExtractFiberResponse } from "../../shared/messages";

interface PuzzleWall {
  cellIdx: number;
  direction: string; // "WallDirection_DOWN" | "WallDirection_RIGHT" | etc.
}

interface TrailGamePuzzle {
  gridSize: number;
  orderedSequence: number[];
  solution: number[];
  walls: PuzzleWall[];
}

async function extractPuzzle(): Promise<TrailGamePuzzle | null> {
  // Try the puzzle path first, then fall back to a few alternate paths in case
  // LinkedIn nests it differently.
  const tryPaths = [
    "game.puzzle.trailGamePuzzle",
    "game.puzzle.puzzle.trailGamePuzzle",
    "gameData.puzzle.trailGamePuzzle",
  ];
  for (const path of tryPaths) {
    const req: ExtractFiberRequest = {
      type: "extractFiber",
      selector: '[data-testid="interactive-grid"]',
      path,
      maxDepth: 50,
    };
    const resp = (await chrome.runtime.sendMessage(req)) as ExtractFiberResponse;
    if (resp.ok) {
      const v = resp.value as TrailGamePuzzle;
      if (v && Array.isArray(v.walls) && Array.isArray(v.orderedSequence)) {
        console.log(`[Zip] extracted puzzle via path "${path}"`);
        return v;
      }
    } else {
      console.log(`[Zip] path "${path}" failed: ${resp.error}`);
    }
  }
  return null;
}

export async function solveZip(): Promise<string> {
  await waitForSelector('[data-testid="interactive-grid"]', 8000);

  const puzzle = await extractPuzzle();
  if (!puzzle) {
    throw new Error("Zip: could not extract puzzle from React state");
  }
  const size = puzzle.gridSize;
  console.log(
    `[Zip] puzzle: gridSize=${size}, waypoints=${puzzle.orderedSequence.length}, walls=${puzzle.walls.length}`,
  );

  const cellEls = $all<HTMLElement>("[data-cell-idx]");
  if (cellEls.length === 0) throw new Error("Zip: no cells in DOM");
  cellEls.sort((a, b) => Number(a.dataset.cellIdx ?? -1) - Number(b.dataset.cellIdx ?? -1));

  // Build solver inputs from the authoritative puzzle definition.
  const numbers = new Map<number, number>();
  puzzle.orderedSequence.forEach((cellIdx, order) => numbers.set(cellIdx, order + 1));

  const walls = new Set<string>();
  const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  for (const w of puzzle.walls) {
    const i = w.cellIdx;
    const r = Math.floor(i / size);
    const c = i % size;
    switch (w.direction) {
      case "WallDirection_DOWN":
        if (r + 1 < size) walls.add(edgeKey(i, i + size));
        break;
      case "WallDirection_UP":
        if (r > 0) walls.add(edgeKey(i, i - size));
        break;
      case "WallDirection_RIGHT":
        if (c + 1 < size) walls.add(edgeKey(i, i + 1));
        break;
      case "WallDirection_LEFT":
        if (c > 0) walls.add(edgeKey(i, i - 1));
        break;
    }
  }

  const path = runSolver({ rows: size, cols: size, numbers, walls });
  if (!path) throw new Error("Zip: solver failed despite authoritative puzzle data");
  console.log(`[Zip] solver path (${path.length} cells):`, path);

  const points = path.map((i) => centerOf(cellEls[i]));
  await attachDebugger();
  try {
    await trustedDrag(points, { slow: true });
  } finally {
    await detachDebugger();
  }
  return `${path.length} cells`;
}
