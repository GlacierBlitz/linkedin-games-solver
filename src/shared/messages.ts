import type { GameId } from "./types";

export type SolveRequest = { type: "solve"; game: GameId };
export type SolveGameRequest = { type: "solveGame"; game: GameId };
export type SolveAllRequest = { type: "solveAll" };
export type LlmRequest = { type: "llm"; prompt: string; system?: string };
export type ReactClickRequest = { type: "reactClick"; selector: string };
export type TrustedClickRequest = {
  type: "trustedClick";
  // Either provide a CSS selector (resolved in the page) or explicit coordinates.
  selector?: string;
  x?: number;
  y?: number;
  clicks?: number; // default 1
};
export type TrustedDragRequest = {
  type: "trustedDrag";
  points: Array<{ x: number; y: number }>; // path in client coords
  slow?: boolean; // add per-move delays for sortable widgets
  holdMs?: number; // hold after press before moving (for long-press sortables)
  touch?: boolean; // dispatch touch events instead of mouse events
};
export type TrustedTypeRequest = {
  type: "trustedType";
  text: string;
};
export type ExtractFiberRequest = {
  type: "extractFiber";
  selector: string;
  // Walk up to N levels of memoizedProps, returning any that match the key path.
  // Path is dot-separated (e.g. "game.puzzle.trailGamePuzzle").
  path: string;
  maxDepth?: number;
};
export type ExtractFiberResponse = { ok: true; value: unknown } | { ok: false; error: string };
export type DebuggerLifecycleRequest = { type: "debuggerAttach" } | { type: "debuggerDetach" };

export type LlmResponse = { ok: true; text: string } | { ok: false; error: string };
export type SolveResponse = { ok: true; detail?: string } | { ok: false; error: string };
export type ReactClickResponse = { ok: true; via: string } | { ok: false; error: string };
export type TrustedClickResponse = { ok: true } | { ok: false; error: string };

export type RuntimeMessage =
  | SolveRequest
  | SolveGameRequest
  | SolveAllRequest
  | LlmRequest
  | ReactClickRequest
  | TrustedClickRequest
  | TrustedDragRequest
  | TrustedTypeRequest
  | ExtractFiberRequest
  | DebuggerLifecycleRequest;
