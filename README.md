# LinkedIn Games Solver

Chrome extension (Manifest V3) that solves LinkedIn's daily games with one click.

**Supported games:** Patches · Mini Sudoku · Zip · Tango · Queens · Pinpoint · Crossclimb

- **Grid puzzles** (Queens, Tango, Sudoku, Patches, Zip) are solved entirely locally with deterministic algorithms — no API key required.
- **Word games** (Crossclimb middle + end clues, Pinpoint category) use an LLM of your choice (OpenAI, Anthropic Claude, or Google Gemini). You provide your own key, stored in `chrome.storage.sync`.

A single **Solve All** button runs through every game sequentially.

## Quick install (for friends)

```bash
git clone https://github.com/GlacierBlitz/linkedin-games-solver.git
cd linkedin-games-solver
npm install
npm run build
```

Then in Chrome:

1. Open `chrome://extensions`
2. Toggle **Developer mode** (top-right)
3. Click **Load unpacked** → select the `dist/` folder
4. Pin the extension icon to your toolbar

That's it. Click the icon on any page, then click a game (or **Solve All**) — the extension navigates to LinkedIn and solves it.

A few heads-ups:

- **The `debugger` permission is required.** Chrome will mention "Debug attached devices" when you load the extension — it's how we dispatch trusted input (LinkedIn's React handlers ignore synthetic clicks). Normal, expected.
- **A yellow "LinkedIn Games Solver started debugging this browser" banner appears while a solve runs.** It auto-detaches when the solve finishes.
- **API key is optional.** Only needed for Crossclimb and Pinpoint. Open Settings on the extension to choose a provider (OpenAI / Anthropic / Gemini), pick a model, and paste your key. Everything else solves locally for free.
- **Using LLM features costs whatever your provider charges.** Each Crossclimb solve does 1–3 API calls; each Pinpoint solve does 1–5. Negligible on cheap models.
- **This is against LinkedIn's Terms of Service.** Personal use among friends is unlikely to draw attention, but don't expect it to survive a takedown if LinkedIn notices.

## Install (longer version)

```bash
npm install
npm run build
```

Then load `dist/` as an unpacked extension as described above. To update later, `git pull && npm run build` and click the reload icon on the extension's card in `chrome://extensions`.

The extension requires the **`debugger` permission** because LinkedIn's React handlers ignore untrusted (`isTrusted: false`) events. We dispatch real, trusted input via Chrome DevTools Protocol's `Input.dispatchMouseEvent` / `Input.dispatchTouchEvent` / `Input.dispatchKeyEvent`.

## Usage

1. Click the extension icon on any page.
2. Click a game (or **Solve All**) — the extension navigates to `linkedin.com/games/<slug>/`, scrapes the puzzle, solves it, and applies the answer.
3. The popup shows live status. Each game button gets a ✓ or ✗ once it's done.

## Development

```bash
npm run dev        # Vite dev server (HMR for popup/options)
npm test           # solver unit tests
npm run build      # production build into dist/
```

Workflow: run `npm run build`, load `dist/` in `chrome://extensions` once, then reload the extension from `chrome://extensions` after each change. Content scripts and the service worker don't HMR — full reloads are most reliable.

## Architecture

```
src/
  popup/                React UI with per-game buttons + Solve All
  options/              React form for LLM provider/model/key
  background/
    service-worker.ts   Owns: navigation, batch orchestration, CDP debugger,
                        chrome.scripting.executeScript({world: "MAIN"}),
                        LLM proxy calls (CORS-friendly).
  content/
    router.ts           Dispatches solve messages to per-game modules.
    games/*.ts          Per-game: scrape → solve → apply.
  solvers/*.ts          Pure TypeScript, no DOM, unit-tested.
  dom/                  Helpers for trusted input + selectors.
  llm/
    client.ts           Provider-agnostic wrapper.
    providers/          openai.ts, anthropic.ts, gemini.ts
  shared/               Types, message schemas, game colors/labels/URLs.
```

### Input pipeline

LinkedIn's games run on React (Queens, Tango, Zip, Sudoku, Patches, Pinpoint) and Ember (Crossclimb). Their event handlers either filter on `isTrusted` or read state via touch events not synthesizable from content scripts. We work around this with:

- **`chrome.debugger` + CDP** for trusted mouse, touch, and keyboard input. Used by every game.
- **Main-world script injection** via `chrome.scripting.executeScript({world: "MAIN"})` for the few places where we need to access React internals (currently: extracting Zip's puzzle definition from the React fiber tree, since walls aren't surfaced in the DOM).

### Per-game notes

| Game        | How we read the puzzle                                                          | How we solve                                                  | How we apply                                                   |
| ----------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------- |
| **Queens**  | Aria-label `"…color Rose Pink…"` per cell.                                      | Row-by-row backtracking: column / region / king-adjacency.   | Trusted clicks. Cycle empty → X → queen.                       |
| **Tango**   | `data-cell-idx` cells + `<svg aria-label="Sun"/"Moon">` + `[data-shape]` edges. | Constraint propagation + backtracking.                        | Trusted clicks.                                                |
| **Zip**     | **React fiber walk** for waypoints + walls (the only reliable source).          | DFS Hamiltonian path with ordered waypoints, connectivity prune. | Trusted mouse drag along the path, interpolated.            |
| **Sudoku**  | `data-cell-idx` + aria-label digit.                                             | 6×6 backtracking with 2×3 boxes, MRV heuristic.               | Trusted click + trusted type per cell.                         |
| **Patches** | `data-shape="PatchesShapeConstraint_*"` + `[data-testid="patches-clue-number-N"]`. | Backtracking rectangle exact-cover, MRV.                   | Trusted mouse drag in a snake-path covering each rectangle.    |
| **Crossclimb** | `.crossclimb__guess--middle` rows + `.crossclimb__clue` text.                | LLM solves middle clues; we derive ladder via Hamming-1 Hamiltonian path; LLM solves the combined end clue once it reveals. | Trusted touch drag for sortable; trusted type for letters. |
| **Pinpoint** | `.pinpoint__card__container.flipped > .pinpoint__card--clue`.                  | LLM with few-shot examples; up to 5 progressive guesses.      | Trusted click on input + trusted type + autocomplete click.    |

## Solvers

All grid solvers live in `src/solvers/` as pure TypeScript and have unit tests (`npm test`):

- **`queens.ts`** — row-by-row backtracking with column, region, and king-adjacency constraints.
- **`tango.ts`** — backtracking with partial-validity pruning (3+3 counts, no-three-in-a-row, `=`/`x` edges).
- **`zip.ts`** — DFS Hamiltonian path through every cell, must hit numbered waypoints in order. Prunes when an unvisited cell becomes unreachable.
- **`sudoku.ts`** — backtracking with the MRV (minimum remaining values) heuristic.
- **`patches.ts`** — rectangle exact-cover via backtracking + MRV.
- **`crossclimb.ts`** — builds Hamming-1 adjacency graph and finds the Hamiltonian path with fixed endpoints.

## Troubleshooting

**"No cells found" / selector errors**
LinkedIn occasionally rotates CSS class hashes or refactors the DOM. Open DevTools on the affected game page, inspect the board, and update the selectors in the matching `src/content/games/*.ts`. We avoid hash-based class selectors and prefer stable signals: `data-testid`, `aria-label`, `data-*` attributes.

**Zip: "could not extract puzzle from React state"**
The Zip puzzle definition lives in React fiber props. If LinkedIn restructures this, the extractor in `src/content/games/zip.ts` may need a new path. The current code tries `game.puzzle.trailGamePuzzle` and a couple of fallbacks. Run the diagnostics in the page console (DevTools → Console) — paste the fiber-tree walk from earlier git history if needed.

**Crossclimb: "middle ladder invalid after 3 attempts"**
The LLM couldn't produce 5 answers that form a Hamming-1 chain. Usually means a clue was ambiguous or the model isn't strong enough. Try a stronger model in Settings — `claude-opus-4-7`, `gpt-5.5-pro`, or `gemini-2.5-pro` work best.

**Crossclimb / Pinpoint: "No API key configured"**
Open the extension's Settings page, pick a provider, choose a model, and paste your key.

**Yellow "started debugging this browser" banner**
Expected — that's the `chrome.debugger` API attaching while a solve runs. It detaches automatically after each game (and after the whole batch when using Solve All).

## Limitations

- Selectors are best-effort and may need touch-ups when LinkedIn refactors. Zip's wall encoding has changed multiple times; we now bypass it by reading React state directly.
- Pinpoint LLM accuracy varies by model and category obscurity.
- Crossclimb sometimes picks a wrong-but-Hamming-1 answer that doesn't actually match the clue. Stronger models reduce this.
- No anti-bot mitigations. LinkedIn does not appear to detect this for games, but YMMV.
- Streak persistence depends on LinkedIn's submit flow recognizing the trusted input. Verify the puzzle completion screen appears.

## Disclaimer

For personal and educational use. Solving the games this way defeats the point — use sparingly.
