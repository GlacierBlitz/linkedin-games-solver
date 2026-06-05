export type GameId =
  | "queens"
  | "tango"
  | "zip"
  | "crossclimb"
  | "pinpoint"
  | "sudoku"
  | "patches";

export const GAMES: readonly GameId[] = [
  "patches",
  "sudoku",
  "zip",
  "tango",
  "queens",
  "pinpoint",
  "crossclimb",
] as const;

export const GAME_URLS: Record<GameId, string> = {
  queens: "https://www.linkedin.com/games/queens/",
  tango: "https://www.linkedin.com/games/tango/",
  zip: "https://www.linkedin.com/games/zip/",
  crossclimb: "https://www.linkedin.com/games/crossclimb/",
  pinpoint: "https://www.linkedin.com/games/pinpoint/",
  sudoku: "https://www.linkedin.com/games/mini-sudoku/",
  patches: "https://www.linkedin.com/games/patches/",
};

export const GAME_LABELS: Record<GameId, string> = {
  queens: "Queens",
  tango: "Tango",
  zip: "Zip",
  crossclimb: "Crossclimb",
  pinpoint: "Pinpoint",
  sudoku: "Mini Sudoku",
  patches: "Patches",
};

// Brand colors for each game (soft pastel tints matching LinkedIn's UI).
export const GAME_COLORS: Record<GameId, { bg: string; fg: string; emoji: string }> = {
  patches: { bg: "#fedada", fg: "#202020", emoji: "🧩" },
  sudoku: { bg: "#d6faef", fg: "#202020", emoji: "🔢" },
  zip: { bg: "#ffdccd", fg: "#202020", emoji: "⚡" },
  tango: { bg: "#e9edf1", fg: "#202020", emoji: "🌞" },
  queens: { bg: "#f6ecff", fg: "#202020", emoji: "♛" },
  pinpoint: { bg: "#e0f0ff", fg: "#202020", emoji: "📍" },
  crossclimb: { bg: "#def9fd", fg: "#202020", emoji: "🪜" },
};

export type LlmProvider = "openai" | "anthropic" | "gemini";

export interface LlmSettings {
  provider: LlmProvider;
  apiKey: string;
  model?: string;
}

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5-20251001",
  gemini: "gemini-2.0-flash",
};

// Curated list of useful models per provider. Ordered from most-capable to
// fastest/cheapest. Users can still type a custom model name via the "Custom…"
// option.
export const PROVIDER_MODELS: Record<LlmProvider, string[]> = {
  openai: [
    "gpt-5.5-pro",
    "gpt-5.5",
    "gpt-5.4-pro",
    "gpt-5.4",
    "gpt-5.4-mini",
    "gpt-5.4-nano",
    "gpt-4o",
    "gpt-4o-mini",
    "gpt-4.1",
    "gpt-4.1-mini",
    "o3",
    "o3-mini",
    "o4-mini",
  ],
  anthropic: [
    "claude-opus-4-8",
    "claude-opus-4-7",
    "claude-sonnet-4-6",
    "claude-haiku-4-5-20251001",
  ],
  gemini: [
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-pro",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
  ],
};
