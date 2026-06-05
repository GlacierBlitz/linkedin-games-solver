import { callLlm } from "../llm/client";
import { GAME_URLS, GAMES, type GameId } from "../shared/types";
import type {
  RuntimeMessage,
  LlmResponse,
  ReactClickResponse,
  TrustedClickResponse,
  SolveResponse,
} from "../shared/messages";

// Background-driven solve: popup may close on tab navigation, so we run the
// whole flow here (navigate → wait for content script → send solve).
async function solveGame(game: GameId): Promise<SolveResponse> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let tabId = tab?.id;
  if (!tabId) return { ok: false, error: "no active tab" };
  const targetUrl = GAME_URLS[game];

  if (!tab?.url?.startsWith(targetUrl)) {
    await chrome.tabs.update(tabId, { url: targetUrl });
    await new Promise<void>((resolve) => {
      const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
        if (id === tabId && info.status === "complete") {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    });
  }

  // Ping content script until it responds (up to 10s).
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const r = (await chrome.tabs.sendMessage(tabId, { type: "ping" })) as { ok: boolean } | undefined;
      if (r?.ok) break;
    } catch {
      // No receiver yet.
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  try {
    const resp = (await chrome.tabs.sendMessage(tabId, { type: "solve", game })) as SolveResponse;
    return resp;
  } catch (e) {
    return { ok: false, error: String((e as Error)?.message ?? e) };
  }
}

// Status is stored so the popup can read the last result when reopened.
let lastStatus: { game: GameId; result: SolveResponse; at: number } | null = null;
let inFlight: GameId | null = null;
let batchProgress: { results: Array<{ game: GameId; result: SolveResponse }>; total: number } | null = null;

// ────────────────────────────────────────────────────────────────────
// Debugger / CDP-based trusted input
// ────────────────────────────────────────────────────────────────────

const attached = new Map<number, Promise<void>>();

async function attachDebugger(tabId: number): Promise<void> {
  if (attached.has(tabId)) return attached.get(tabId)!;
  const p = new Promise<void>((resolve, reject) => {
    chrome.debugger.attach({ tabId }, "1.3", () => {
      if (chrome.runtime.lastError) {
        // Already-attached errors are recoverable.
        const msg = chrome.runtime.lastError.message ?? "";
        if (msg.includes("already attached")) return resolve();
        return reject(new Error(msg));
      }
      resolve();
    });
  });
  attached.set(tabId, p);
  try {
    await p;
  } catch (e) {
    attached.delete(tabId);
    throw e;
  }
  return p;
}

async function detachDebugger(tabId: number): Promise<void> {
  if (!attached.has(tabId)) return;
  attached.delete(tabId);
  await new Promise<void>((resolve) =>
    chrome.debugger.detach({ tabId }, () => {
      // ignore lastError on detach
      resolve();
    }),
  );
}

chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId !== undefined) attached.delete(source.tabId);
});

function sendCdp<T = unknown>(tabId: number, method: string, params: object): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand({ tabId }, method, params, (result) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      resolve(result as T);
    });
  });
}

async function resolveSelectorToPoint(
  tabId: number,
  selector: string,
): Promise<{ x: number; y: number } | null> {
  // Use chrome.scripting to read the bounding rect; cheaper than CDP DOM.querySelector.
  const [res] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: (sel: string) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    args: [selector],
  });
  return (res?.result as { x: number; y: number } | null) ?? null;
}

async function trustedClickAt(tabId: number, x: number, y: number, clicks = 1): Promise<void> {
  await attachDebugger(tabId);
  // Move first so hover handlers run.
  await sendCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x,
    y,
    button: "none",
    buttons: 0,
  });
  for (let i = 0; i < clicks; i++) {
    await sendCdp(tabId, "Input.dispatchMouseEvent", {
      type: "mousePressed",
      x,
      y,
      button: "left",
      buttons: 1,
      clickCount: 1,
    });
    await sendCdp(tabId, "Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x,
      y,
      button: "left",
      buttons: 0,
      clickCount: 1,
    });
  }
}

async function trustedType(tabId: number, text: string): Promise<void> {
  await attachDebugger(tabId);
  for (const ch of text) {
    await sendCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyDown",
      text: ch,
      unmodifiedText: ch,
      key: ch,
    });
    await sendCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: ch,
    });
  }
}

async function trustedTouchDrag(
  tabId: number,
  points: Array<{ x: number; y: number }>,
  slow = false,
  holdMs = 0,
): Promise<void> {
  if (points.length === 0) return;
  await attachDebugger(tabId);
  const first = points[0];
  await sendCdp(tabId, "Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: first.x, y: first.y, id: 1, force: 1 }],
  });
  if (holdMs > 0) await new Promise((r) => setTimeout(r, holdMs));
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const mid = { x: (prev.x + cur.x) / 2, y: (prev.y + cur.y) / 2 };
    await sendCdp(tabId, "Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: mid.x, y: mid.y, id: 1, force: 1 }],
    });
    if (slow) await new Promise((r) => setTimeout(r, 16));
    await sendCdp(tabId, "Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: cur.x, y: cur.y, id: 1, force: 1 }],
    });
    if (slow) await new Promise((r) => setTimeout(r, 16));
  }
  const last = points[points.length - 1];
  await sendCdp(tabId, "Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [{ x: last.x, y: last.y, id: 1, force: 0 }],
  });
}

async function trustedDrag(
  tabId: number,
  points: Array<{ x: number; y: number }>,
  slow = false,
  holdMs = 0,
): Promise<void> {
  if (points.length === 0) return;
  await attachDebugger(tabId);
  const first = points[0];
  await sendCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: first.x,
    y: first.y,
    button: "none",
    buttons: 0,
  });
  await sendCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: first.x,
    y: first.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  // Long-press hold: stay at the press location for `holdMs` to engage sortables
  // that require a hold before drag (Ember/touch-style sortables).
  if (holdMs > 0) await new Promise((r) => setTimeout(r, holdMs));
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const mid = { x: (prev.x + cur.x) / 2, y: (prev.y + cur.y) / 2 };
    await sendCdp(tabId, "Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: mid.x,
      y: mid.y,
      button: "left",
      buttons: 1,
    });
    if (slow) await new Promise((r) => setTimeout(r, 16));
    await sendCdp(tabId, "Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: cur.x,
      y: cur.y,
      button: "left",
      buttons: 1,
    });
    if (slow) await new Promise((r) => setTimeout(r, 16));
  }
  const last = points[points.length - 1];
  await sendCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: last.x,
    y: last.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
}

// ────────────────────────────────────────────────────────────────────
// Fallback: React handler invocation (kept for non-trusted use cases)
// ────────────────────────────────────────────────────────────────────

function mainWorldReactClick(selector: string): { ok: boolean; via?: string; error?: string } {
  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) return { ok: false, error: `no element matching ${selector}` };
  function getProps(node: Element): Record<string, unknown> | null {
    const key = Object.keys(node).find((k) => k.startsWith("__reactProps$"));
    if (!key) return null;
    return (node as unknown as Record<string, unknown>)[key] as Record<string, unknown>;
  }
  el.click();
  void getProps;
  return { ok: true, via: "native-click-fallback" };
}

// Walk up the React fiber tree from a selector-matched DOM node, looking for
// memoizedProps that contain the given dot-path. Returns the resolved value as
// a JSON-safe object (with BigInts stringified).
function mainWorldExtractFiber(selector: string, path: string, maxDepth: number): {
  ok: boolean;
  value?: unknown;
  error?: string;
  depth?: number;
} {
  function safeJson(v: unknown, depth = 0): unknown {
    if (depth > 8) return "[deep]";
    if (v === null || v === undefined) return v;
    if (typeof v === "bigint") return String(v);
    if (typeof v === "function") return "[function]";
    if (typeof v !== "object") return v;
    if (Array.isArray(v)) return v.slice(0, 500).map((x) => safeJson(x, depth + 1));
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).slice(0, 100)) {
      try {
        out[k] = safeJson((v as Record<string, unknown>)[k], depth + 1);
      } catch {
        out[k] = "[err]";
      }
    }
    return out;
  }
  let domNode = document.querySelector(selector) as Element | null;
  if (!domNode) return { ok: false, error: `no element matching ${selector}` };
  let fiber: { return?: unknown; memoizedProps?: unknown } | null = null;
  while (domNode && !fiber) {
    const keys = Object.keys(domNode);
    const k = keys.find(
      (x) => x.startsWith("__reactFiber$") || x.startsWith("__reactInternalInstance$"),
    );
    if (k) {
      fiber = (domNode as unknown as Record<string, unknown>)[k] as typeof fiber;
      break;
    }
    domNode = domNode.parentElement;
  }
  if (!fiber) return { ok: false, error: "no __reactFiber on element or ancestors" };

  const segments = path.split(".");
  for (let i = 0; i < maxDepth && fiber; i++) {
    const props = (fiber as { memoizedProps?: unknown }).memoizedProps;
    if (props && typeof props === "object") {
      let cur: unknown = props;
      let ok = true;
      for (const seg of segments) {
        if (cur && typeof cur === "object" && seg in (cur as Record<string, unknown>)) {
          cur = (cur as Record<string, unknown>)[seg];
        } else {
          ok = false;
          break;
        }
      }
      if (ok && cur !== undefined && cur !== null) {
        return { ok: true, value: safeJson(cur), depth: i };
      }
    }
    fiber = (fiber as { return?: typeof fiber }).return ?? null;
  }
  return { ok: false, error: `path "${path}" not found within ${maxDepth} ancestors` };
}

// ────────────────────────────────────────────────────────────────────
// Message router
// ────────────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg: RuntimeMessage | { type: "lastStatus" }, sender, sendResponse) => {
  if (msg.type === "solveGame") {
    if (inFlight) {
      sendResponse({ ok: false, error: `already solving ${inFlight}` });
      return false;
    }
    inFlight = msg.game;
    lastStatus = null;
    solveGame(msg.game)
      .then((result) => {
        lastStatus = { game: msg.game, result, at: Date.now() };
        inFlight = null;
      })
      .catch((e) => {
        lastStatus = { game: msg.game, result: { ok: false, error: String(e?.message ?? e) }, at: Date.now() };
        inFlight = null;
      });
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "solveAll") {
    if (inFlight || batchProgress) {
      sendResponse({ ok: false, error: `already solving ${inFlight ?? "batch"}` });
      return false;
    }
    batchProgress = { results: [], total: GAMES.length };
    (async () => {
      for (const game of GAMES) {
        inFlight = game;
        lastStatus = null;
        try {
          const result = await solveGame(game);
          lastStatus = { game, result, at: Date.now() };
          batchProgress!.results.push({ game, result });
        } catch (e) {
          const result: SolveResponse = { ok: false, error: String((e as Error)?.message ?? e) };
          lastStatus = { game, result, at: Date.now() };
          batchProgress!.results.push({ game, result });
        }
        inFlight = null;
        // 4-second breather between games so navigation/cleanup settles and
        // each game's completion screen is visible briefly.
        await new Promise((r) => setTimeout(r, 4000));
      }
      // Keep batchProgress around so popup can show the summary; clear after a delay.
      setTimeout(() => {
        batchProgress = null;
      }, 30_000);
    })();
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "lastStatus") {
    sendResponse({ inFlight, last: lastStatus, batch: batchProgress });
    return false;
  }
  if (msg.type === "llm") {
    callLlm(msg.prompt, msg.system)
      .then((text) => sendResponse({ ok: true, text } satisfies LlmResponse))
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies LlmResponse));
    return true;
  }

  const tabId = sender.tab?.id;

  if (msg.type === "reactClick") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies ReactClickResponse);
      return false;
    }
    chrome.scripting
      .executeScript({
        target: { tabId },
        world: "MAIN",
        func: mainWorldReactClick,
        args: [msg.selector],
      })
      .then((results) => {
        const r = results[0]?.result as { ok: boolean; via?: string; error?: string } | undefined;
        if (!r) sendResponse({ ok: false, error: "no result" } satisfies ReactClickResponse);
        else if (r.ok) sendResponse({ ok: true, via: r.via ?? "unknown" } satisfies ReactClickResponse);
        else sendResponse({ ok: false, error: r.error ?? "unknown" } satisfies ReactClickResponse);
      })
      .catch((e) =>
        sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies ReactClickResponse),
      );
    return true;
  }

  if (msg.type === "extractFiber") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" });
      return false;
    }
    chrome.scripting
      .executeScript({
        target: { tabId },
        world: "MAIN",
        func: mainWorldExtractFiber,
        args: [msg.selector, msg.path, msg.maxDepth ?? 50],
      })
      .then((results) => {
        const r = results[0]?.result as
          | { ok: boolean; value?: unknown; error?: string; depth?: number }
          | undefined;
        if (!r) sendResponse({ ok: false, error: "no result" });
        else if (r.ok) sendResponse({ ok: true, value: r.value });
        else sendResponse({ ok: false, error: r.error ?? "unknown" });
      })
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }));
    return true;
  }

  if (msg.type === "trustedClick") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies TrustedClickResponse);
      return false;
    }
    (async () => {
      try {
        let x = msg.x;
        let y = msg.y;
        if ((x === undefined || y === undefined) && msg.selector) {
          const p = await resolveSelectorToPoint(tabId, msg.selector);
          if (!p) throw new Error(`selector did not match: ${msg.selector}`);
          x = p.x;
          y = p.y;
        }
        if (x === undefined || y === undefined) throw new Error("trustedClick: no target");
        await trustedClickAt(tabId, x, y, msg.clicks ?? 1);
        sendResponse({ ok: true } satisfies TrustedClickResponse);
      } catch (e) {
        sendResponse({ ok: false, error: String((e as Error)?.message ?? e) } satisfies TrustedClickResponse);
      }
    })();
    return true;
  }

  if (msg.type === "trustedType") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies TrustedClickResponse);
      return false;
    }
    (async () => {
      try {
        await trustedType(tabId, msg.text);
        sendResponse({ ok: true } satisfies TrustedClickResponse);
      } catch (e) {
        sendResponse({ ok: false, error: String((e as Error)?.message ?? e) } satisfies TrustedClickResponse);
      }
    })();
    return true;
  }

  if (msg.type === "trustedDrag") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies TrustedClickResponse);
      return false;
    }
    (async () => {
      try {
        if (msg.touch) await trustedTouchDrag(tabId, msg.points, msg.slow, msg.holdMs);
        else await trustedDrag(tabId, msg.points, msg.slow, msg.holdMs);
        sendResponse({ ok: true } satisfies TrustedClickResponse);
      } catch (e) {
        sendResponse({ ok: false, error: String((e as Error)?.message ?? e) } satisfies TrustedClickResponse);
      }
    })();
    return true;
  }

  if (msg.type === "debuggerAttach") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies TrustedClickResponse);
      return false;
    }
    attachDebugger(tabId)
      .then(() => sendResponse({ ok: true } satisfies TrustedClickResponse))
      .catch((e) =>
        sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies TrustedClickResponse),
      );
    return true;
  }

  if (msg.type === "debuggerDetach") {
    if (!tabId) {
      sendResponse({ ok: false, error: "no tab id" } satisfies TrustedClickResponse);
      return false;
    }
    detachDebugger(tabId)
      .then(() => sendResponse({ ok: true } satisfies TrustedClickResponse))
      .catch((e) =>
        sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies TrustedClickResponse),
      );
    return true;
  }

  return false;
});
