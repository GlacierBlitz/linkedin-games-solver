import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  DEFAULT_MODELS,
  PROVIDER_MODELS,
  type LlmProvider,
  type LlmSettings,
} from "../shared/types";

const PROVIDERS: { id: LlmProvider; label: string }[] = [
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic (Claude)" },
  { id: "gemini", label: "Google Gemini" },
];

const CUSTOM = "__custom__";

function App() {
  const [settings, setSettings] = useState<LlmSettings>({
    provider: "anthropic",
    apiKey: "",
    model: DEFAULT_MODELS.anthropic,
  });
  const [saved, setSaved] = useState(false);
  // Track whether the user wants to type a custom model rather than pick from
  // the dropdown. Auto-detected when the saved model isn't in the curated list.
  const [useCustom, setUseCustom] = useState(false);

  useEffect(() => {
    chrome.storage.sync.get(["llm"]).then((r) => {
      if (r.llm) {
        setSettings(r.llm);
        const known = PROVIDER_MODELS[r.llm.provider as LlmProvider] ?? [];
        setUseCustom(!known.includes(r.llm.model ?? ""));
      }
    });
  }, []);

  async function save() {
    await chrome.storage.sync.set({ llm: settings });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  function setProvider(p: LlmProvider) {
    setSettings((s) => ({ ...s, provider: p, model: DEFAULT_MODELS[p] }));
    setUseCustom(false);
  }

  function setModel(m: string) {
    if (m === CUSTOM) {
      setUseCustom(true);
      return;
    }
    setUseCustom(false);
    setSettings((s) => ({ ...s, model: m }));
  }

  const knownModels = PROVIDER_MODELS[settings.provider] ?? [];
  const selectValue = useCustom ? CUSTOM : settings.model ?? "";

  return (
    <div>
      <h2>Settings</h2>
      <p style={{ color: "#666", fontSize: 13 }}>
        Used only for Crossclimb (end-clue answers) and Pinpoint (category guessing). Grid games
        (Queens, Tango, Zip) are solved locally and don't need a key.
      </p>

      <label style={{ display: "block", marginTop: 16, fontSize: 13, fontWeight: 600 }}>
        Provider
      </label>
      <select
        value={settings.provider}
        onChange={(e) => setProvider(e.target.value as LlmProvider)}
        style={{ width: "100%", padding: 6, marginTop: 4 }}
      >
        {PROVIDERS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>

      <label style={{ display: "block", marginTop: 16, fontSize: 13, fontWeight: 600 }}>
        API Key
      </label>
      <input
        type="password"
        value={settings.apiKey}
        onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })}
        placeholder="sk-…"
        style={{ width: "100%", padding: 6, marginTop: 4, boxSizing: "border-box" }}
      />

      <label style={{ display: "block", marginTop: 16, fontSize: 13, fontWeight: 600 }}>
        Model
      </label>
      <select
        value={selectValue}
        onChange={(e) => setModel(e.target.value)}
        style={{ width: "100%", padding: 6, marginTop: 4 }}
      >
        {knownModels.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
        <option value={CUSTOM}>Custom…</option>
      </select>
      {useCustom && (
        <input
          type="text"
          value={settings.model ?? ""}
          onChange={(e) => setSettings({ ...settings, model: e.target.value })}
          placeholder="Enter model name"
          style={{
            width: "100%",
            padding: 6,
            marginTop: 6,
            boxSizing: "border-box",
          }}
        />
      )}

      <button
        onClick={save}
        style={{
          marginTop: 20,
          padding: "8px 16px",
          background: "#0a66c2",
          color: "white",
          border: "none",
          borderRadius: 4,
          cursor: "pointer",
        }}
      >
        Save
      </button>
      {saved && <span style={{ marginLeft: 10, color: "#0a7f3f" }}>Saved ✓</span>}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
