import type { LlmSettings } from "../../shared/types";

/**
 * Calls OpenAI's Responses API (/v1/responses). This is the unified endpoint
 * for all current OpenAI models — gpt-4o family, gpt-4.1 family, gpt-5 family,
 * and o-series reasoning models. The older chat completions endpoint does not
 * accept gpt-5 / o-series models.
 *
 * Shape:
 *   - System prompt → top-level `instructions` field
 *   - User prompt → `input` (string or message array)
 *   - Response text → walked from `output_text` (convenience) or output items
 */
export async function callOpenAI(s: LlmSettings, prompt: string, system?: string): Promise<string> {
  const model = s.model ?? "gpt-4o-mini";
  // Reasoning models (gpt-5*, o-series) reject `temperature` — they have a
  // separate `reasoning` config. Other models accept temperature normally.
  const isReasoningModel = /^(gpt-5|o\d)/i.test(model);

  const body: Record<string, unknown> = {
    model,
    input: prompt,
  };
  if (system) body.instructions = system;
  if (!isReasoningModel) body.temperature = 0;

  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${s.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${await r.text()}`);

  const data = await r.json();

  // Preferred: SDK convenience field that flattens output to a single string.
  if (typeof data.output_text === "string" && data.output_text.length > 0) {
    return data.output_text;
  }

  // Fallback: walk the structured output array. Each item has type "message"
  // (with content blocks containing text) or "reasoning" (which we skip).
  const output = data.output as Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }> | undefined;
  if (Array.isArray(output)) {
    for (const item of output) {
      if (item.type !== "message" || !Array.isArray(item.content)) continue;
      for (const block of item.content) {
        if ((block.type === "output_text" || block.type === "text") && typeof block.text === "string") {
          return block.text;
        }
      }
    }
  }
  return "";
}
