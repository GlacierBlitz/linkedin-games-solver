export function waitForSelector<T extends Element = Element>(
  selector: string,
  timeoutMs = 5000,
  root: ParentNode = document,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const existing = root.querySelector<T>(selector);
    if (existing) return resolve(existing);
    const obs = new MutationObserver(() => {
      const el = root.querySelector<T>(selector);
      if (el) {
        obs.disconnect();
        resolve(el);
      }
    });
    obs.observe(root === document ? document.body : (root as Node), {
      childList: true,
      subtree: true,
    });
    setTimeout(() => {
      obs.disconnect();
      reject(new Error(`waitForSelector timeout: ${selector}`));
    }, timeoutMs);
  });
}

export function $all<T extends Element = Element>(sel: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(sel));
}

export function $<T extends Element = Element>(sel: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(sel);
}
