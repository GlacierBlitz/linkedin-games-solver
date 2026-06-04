import type { SolveRequest, SolveResponse } from "../shared/messages";
import { solveQueens } from "./games/queens";
import { solveTango } from "./games/tango";
import { solveZip } from "./games/zip";
import { solveCrossclimb } from "./games/crossclimb";
import { solvePinpoint } from "./games/pinpoint";
import { solveSudokuGame } from "./games/sudoku";
import { solvePatchesGame } from "./games/patches";
import type { GameId } from "../shared/types";

const handlers: Record<GameId, () => Promise<string | void>> = {
  queens: solveQueens,
  tango: solveTango,
  zip: solveZip,
  crossclimb: solveCrossclimb,
  pinpoint: solvePinpoint,
  sudoku: solveSudokuGame,
  patches: solvePatchesGame,
};

chrome.runtime.onMessage.addListener((msg: SolveRequest | { type: "ping" }, _sender, sendResponse) => {
  if (msg.type === "ping") {
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type !== "solve") return false;
  const handler = handlers[msg.game];
  if (!handler) {
    sendResponse({ ok: false, error: `unknown game ${msg.game}` } satisfies SolveResponse);
    return false;
  }
  handler()
    .then((detail) =>
      sendResponse({ ok: true, detail: typeof detail === "string" ? detail : undefined } satisfies SolveResponse),
    )
    .catch((e) =>
      sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies SolveResponse),
    );
  return true;
});

console.log("[LinkedIn Games Solver] content router loaded on", location.href);
