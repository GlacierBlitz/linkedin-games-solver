import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GAMES, GAME_LABELS, GAME_COLORS, type GameId } from "../shared/types";
import type { SolveResponse } from "../shared/messages";

type StatusReply = {
  inFlight: GameId | null;
  last: { game: GameId; result: SolveResponse; at: number } | null;
  batch: { results: Array<{ game: GameId; result: SolveResponse }>; total: number } | null;
};

function App() {
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState<GameId | null>(null);
  const [batch, setBatch] = useState<StatusReply["batch"]>(null);
  const [batchActive, setBatchActive] = useState(false);

  async function refreshStatus(): Promise<void> {
    try {
      const r = (await chrome.runtime.sendMessage({ type: "lastStatus" })) as StatusReply;
      setBatch(r.batch);
      const inBatch = !!r.batch && r.batch.results.length < r.batch.total;
      setBatchActive(inBatch);
      if (r.inFlight) {
        setBusy(r.inFlight);
        const idx = r.batch ? r.batch.results.length + 1 : null;
        setStatus(
          inBatch
            ? `Solving ${GAME_LABELS[r.inFlight]} (${idx}/${r.batch!.total})…`
            : `Solving ${GAME_LABELS[r.inFlight]}…`,
        );
      } else if (inBatch) {
        // Between games in a batch.
        setBusy(null);
        setStatus(`Batch in progress (${r.batch!.results.length}/${r.batch!.total})…`);
      } else {
        setBusy(null);
        if (r.last) {
          const { game, result } = r.last;
          if (result.ok)
            setStatus(`✓ ${GAME_LABELS[game]} solved${result.detail ? ` — ${result.detail}` : ""}`);
          else setStatus(`✗ ${GAME_LABELS[game]}: ${result.error}`);
        }
      }
    } catch {
      // Ignore — background may be idle/restarting.
    }
  }

  useEffect(() => {
    refreshStatus();
    const id = setInterval(refreshStatus, 500);
    return () => clearInterval(id);
  }, []);

  async function solve(game: GameId): Promise<void> {
    setBusy(game);
    setStatus(`Starting ${GAME_LABELS[game]}…`);
    try {
      await chrome.runtime.sendMessage({ type: "solveGame", game });
    } catch (e) {
      setStatus(`✗ ${e instanceof Error ? e.message : String(e)}`);
      setBusy(null);
    }
  }

  async function solveAll(): Promise<void> {
    setStatus(`Starting batch (${GAMES.length} games)…`);
    setBatchActive(true);
    try {
      await chrome.runtime.sendMessage({ type: "solveAll" });
    } catch (e) {
      setStatus(`✗ ${e instanceof Error ? e.message : String(e)}`);
      setBatchActive(false);
    }
  }

  const disabled = busy !== null || batchActive;

  return (
    <div>
      <h3
        style={{
          margin: "0 0 10px",
          fontSize: 14,
          fontWeight: 600,
          color: "#202020",
        }}
      >
        LinkedIn Games Solver
      </h3>

      <button
        onClick={solveAll}
        disabled={disabled}
        style={{
          width: "100%",
          padding: "10px 12px",
          fontSize: 13,
          fontWeight: 600,
          border: "1px solid #e9e8e4",
          background: batchActive ? "#dcdcdc" : "#202020",
          color: batchActive ? "#666" : "#fff",
          borderRadius: 6,
          cursor: disabled ? "wait" : "pointer",
          textAlign: "center",
          marginBottom: 10,
          letterSpacing: 0.3,
        }}
      >
        {batchActive ? "Solving all…" : "▶▶ Solve All"}
      </button>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 6,
        }}
      >
        {GAMES.map((g) => {
          const c = GAME_COLORS[g];
          const active = busy === g;
          const batchResult = batch?.results.find((r) => r.game === g);
          const indicator = batchResult
            ? batchResult.result.ok
              ? " ✓"
              : " ✗"
            : active
              ? " …"
              : "";
          return (
            <button
              key={g}
              onClick={() => solve(g)}
              disabled={disabled}
              style={{
                padding: "8px 6px",
                fontSize: 12,
                fontWeight: 500,
                border: active ? "1px solid #202020" : "1px solid #e9e8e4",
                background: c.bg,
                color: c.fg,
                opacity: disabled && !active ? 0.55 : 1,
                borderRadius: 6,
                cursor: disabled ? "wait" : "pointer",
                textAlign: "center",
                transition: "opacity 150ms",
              }}
            >
              {GAME_LABELS[g]}
              {indicator}
            </button>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 10,
          minHeight: 18,
          fontSize: 11,
          color: status.startsWith("✗") ? "#b00" : "#333",
          wordBreak: "break-word",
        }}
      >
        {status}
      </div>

      <button
        onClick={() => chrome.runtime.openOptionsPage()}
        style={{
          width: "100%",
          marginTop: 10,
          padding: "8px 12px",
          fontSize: 12,
          fontWeight: 500,
          border: "1px solid #e9e8e4",
          background: "#ffffff",
          color: "#202020",
          borderRadius: 6,
          cursor: "pointer",
          textAlign: "center",
        }}
      >
        Settings
      </button>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
