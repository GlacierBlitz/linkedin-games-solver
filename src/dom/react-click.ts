// Click via React's onClick handler in the page's main world.
// Routed through the background service worker because:
//   1) content scripts can't call chrome.scripting.executeScript,
//   2) linkedin.com's CSP forbids appending inline <script> tags.
// chrome.scripting.executeScript bypasses CSP entirely.

import type { ReactClickRequest, ReactClickResponse } from "../shared/messages";

export async function reactClick(selector: string): Promise<ReactClickResponse> {
  return (await chrome.runtime.sendMessage({
    type: "reactClick",
    selector,
  } satisfies ReactClickRequest)) as ReactClickResponse;
}

export async function reactClickN(selector: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await reactClick(selector);
}
