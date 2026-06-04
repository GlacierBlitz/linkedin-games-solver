import type {
  TrustedClickRequest,
  TrustedClickResponse,
  TrustedDragRequest,
  DebuggerLifecycleRequest,
} from "../shared/messages";

export async function trustedClick(
  selectorOrPoint: string | { x: number; y: number },
  clicks = 1,
): Promise<void> {
  const req: TrustedClickRequest =
    typeof selectorOrPoint === "string"
      ? { type: "trustedClick", selector: selectorOrPoint, clicks }
      : { type: "trustedClick", x: selectorOrPoint.x, y: selectorOrPoint.y, clicks };
  const resp = (await chrome.runtime.sendMessage(req)) as TrustedClickResponse;
  if (!resp.ok) throw new Error(`trustedClick: ${resp.error}`);
}

export async function trustedType(text: string): Promise<void> {
  const resp = (await chrome.runtime.sendMessage({
    type: "trustedType",
    text,
  })) as TrustedClickResponse;
  if (!resp.ok) throw new Error(`trustedType: ${resp.error}`);
}

export async function trustedDrag(
  points: Array<{ x: number; y: number }>,
  opts: { slow?: boolean; holdMs?: number; touch?: boolean } = {},
): Promise<void> {
  const req: TrustedDragRequest = {
    type: "trustedDrag",
    points,
    slow: opts.slow,
    holdMs: opts.holdMs,
    touch: opts.touch,
  };
  const resp = (await chrome.runtime.sendMessage(req)) as TrustedClickResponse;
  if (!resp.ok) throw new Error(`trustedDrag: ${resp.error}`);
}

export async function attachDebugger(): Promise<void> {
  const req: DebuggerLifecycleRequest = { type: "debuggerAttach" };
  const resp = (await chrome.runtime.sendMessage(req)) as TrustedClickResponse;
  if (!resp.ok) throw new Error(`debuggerAttach: ${resp.error}`);
}

export async function detachDebugger(): Promise<void> {
  const req: DebuggerLifecycleRequest = { type: "debuggerDetach" };
  await chrome.runtime.sendMessage(req);
}

export function centerOf(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
