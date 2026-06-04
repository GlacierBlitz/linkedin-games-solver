import type { LlmSettings } from "../shared/types";
import { callOpenAI } from "./providers/openai";
import { callAnthropic } from "./providers/anthropic";
import { callGemini } from "./providers/gemini";

export async function callLlm(prompt: string, system?: string): Promise<string> {
  const { llm } = (await chrome.storage.sync.get(["llm"])) as { llm?: LlmSettings };
  if (!llm?.apiKey) {
    throw new Error("No API key configured — open extension settings.");
  }
  switch (llm.provider) {
    case "openai":
      return callOpenAI(llm, prompt, system);
    case "anthropic":
      return callAnthropic(llm, prompt, system);
    case "gemini":
      return callGemini(llm, prompt, system);
  }
}

export function extractJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const trimmed = candidate.trim();
  return JSON.parse(trimmed) as T;
}
