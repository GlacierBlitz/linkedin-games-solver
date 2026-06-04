// Zip: find a Hamiltonian path on a grid that visits every cell exactly once,
// touching numbered waypoints in increasing order. Walls block specific edges.

export interface ZipBoard {
  rows: number;
  cols: number;
  numbers: Map<number, number>; // cellIndex -> waypoint number (1..k)
  walls: Set<string>; // "a-b" with a<b, cell indices
}

export function cellIdx(r: number, c: number, cols: number): number {
  return r * cols + c;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function neighbors(idx: number, rows: number, cols: number, walls: Set<string>): number[] {
  const r = Math.floor(idx / cols), c = idx % cols;
  const out: number[] = [];
  const cand: [number, number][] = [
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ];
  for (const [nr, nc] of cand) {
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const ni = cellIdx(nr, nc, cols);
    if (walls.has(edgeKey(idx, ni))) continue;
    out.push(ni);
  }
  return out;
}

export function solveZip(board: ZipBoard): number[] | null {
  const { rows, cols, numbers, walls } = board;
  const total = rows * cols;
  const sortedWaypoints = [...numbers.entries()].sort((a, b) => a[1] - b[1]);
  if (sortedWaypoints.length === 0) return null;
  const start = sortedWaypoints[0][0];
  const waypointCells = sortedWaypoints.map(([cell]) => cell);

  const visited = new Set<number>([start]);
  const path = [start];

  // Connectivity check: from `current`, reachable (excluding visited but allowing current)
  // must include every unvisited cell.
  function connected(current: number): boolean {
    const stack = [current];
    const seen = new Set<number>([current]);
    while (stack.length) {
      const v = stack.pop()!;
      for (const n of neighbors(v, rows, cols, walls)) {
        if (visited.has(n) || seen.has(n)) continue;
        seen.add(n);
        stack.push(n);
      }
    }
    // Every unvisited cell must be reachable.
    for (let i = 0; i < total; i++) {
      if (!visited.has(i) && !seen.has(i)) return false;
    }
    return true;
  }

  function dfs(current: number, nextWaypointIdx: number): boolean {
    if (path.length === total) {
      return current === waypointCells[waypointCells.length - 1] && nextWaypointIdx === waypointCells.length;
    }
    if (!connected(current)) return false;
    for (const n of neighbors(current, rows, cols, walls)) {
      if (visited.has(n)) continue;
      // Waypoint discipline: cannot visit a numbered cell out of order.
      const wp = numbers.get(n);
      if (wp !== undefined) {
        if (nextWaypointIdx >= waypointCells.length) continue;
        if (n !== waypointCells[nextWaypointIdx]) continue;
      }
      visited.add(n);
      path.push(n);
      const advanced = wp !== undefined ? nextWaypointIdx + 1 : nextWaypointIdx;
      if (dfs(n, advanced)) return true;
      visited.delete(n);
      path.pop();
    }
    return false;
  }

  // The first waypoint (smallest number) is the start; next waypoint to seek is index 1.
  if (numbers.get(start) === undefined) return null;
  if (!dfs(start, 1)) return null;
  return [...path];
}
