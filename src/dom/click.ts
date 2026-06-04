function fireMouse(el: Element, type: string, init: MouseEventInit = {}): void {
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  el.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      button: 0,
      clientX: x,
      clientY: y,
      ...init,
    }),
  );
}

export function syntheticClick(el: Element, times = 1): void {
  for (let i = 0; i < times; i++) {
    // HTMLElement.click() is the cleanest path through React's synthetic event
    // system and avoids the hydration mismatch we'd get from raw MouseEvents.
    if (el instanceof HTMLElement) {
      el.click();
      continue;
    }
    fireMouse(el, "pointerdown");
    fireMouse(el, "mousedown");
    fireMouse(el, "pointerup");
    fireMouse(el, "mouseup");
    fireMouse(el, "click");
  }
}

export function syntheticHover(el: Element): void {
  fireMouse(el, "pointerover");
  fireMouse(el, "mouseover");
  fireMouse(el, "pointerenter");
  fireMouse(el, "mouseenter");
}

export function typeText(input: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
