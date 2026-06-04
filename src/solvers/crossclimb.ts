// Crossclimb middle: order N words so that consecutive words differ by exactly one letter
// (Hamming distance 1). The order is unique up to reversal.

export function hamming1(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diffs = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) diffs++;
    if (diffs > 1) return false;
  }
  return diffs === 1;
}

export function orderLadder(words: string[]): string[] | null {
  const n = words.length;
  if (n === 0) return [];
  const adj: number[][] = words.map(() => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (hamming1(words[i], words[j])) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }
  // Hamiltonian path: try every start.
  for (let start = 0; start < n; start++) {
    const visited = new Array(n).fill(false);
    const path: number[] = [];
    visited[start] = true;
    path.push(start);
    if (dfs(start, adj, visited, path, n)) return path.map((i) => words[i]);
  }
  return null;
}

function dfs(v: number, adj: number[][], visited: boolean[], path: number[], n: number): boolean {
  if (path.length === n) return true;
  for (const w of adj[v]) {
    if (visited[w]) continue;
    visited[w] = true;
    path.push(w);
    if (dfs(w, adj, visited, path, n)) return true;
    visited[w] = false;
    path.pop();
  }
  return false;
}
