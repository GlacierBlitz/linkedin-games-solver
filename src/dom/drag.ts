function fire(el: Element, type: string, x: number, y: number): void {
  el.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      button: 0,
      clientX: x,
      clientY: y,
    }),
  );
  el.dispatchEvent(
    new PointerEvent(type.replace("mouse", "pointer"), {
      bubbles: true,
      cancelable: true,
      pointerType: "mouse",
      clientX: x,
      clientY: y,
      button: 0,
    }),
  );
}

function center(el: Element): [number, number] {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

export function dragPath(cells: Element[]): void {
  if (cells.length === 0) return;
  const [sx, sy] = center(cells[0]);
  fire(cells[0], "mousedown", sx, sy);
  for (let i = 1; i < cells.length; i++) {
    const [x, y] = center(cells[i]);
    fire(cells[i], "mousemove", x, y);
    fire(cells[i], "mouseover", x, y);
    fire(cells[i], "mouseenter", x, y);
  }
  const [ex, ey] = center(cells[cells.length - 1]);
  fire(cells[cells.length - 1], "mouseup", ex, ey);
}

export function htmlDragReorder(source: Element, target: Element): void {
  const dt = new DataTransfer();
  const dispatch = (el: Element, type: string) =>
    el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  dispatch(source, "dragstart");
  dispatch(target, "dragenter");
  dispatch(target, "dragover");
  dispatch(target, "drop");
  dispatch(source, "dragend");
}
