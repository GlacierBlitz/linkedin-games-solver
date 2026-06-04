import { $, $all, waitForSelector } from "../../dom/wait";
import {
  attachDebugger,
  detachDebugger,
  trustedClick,
  trustedType,
  centerOf,
} from "../../dom/trusted";
import type { LlmRequest, LlmResponse } from "../../shared/messages";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callLlm(prompt: string, system?: string): Promise<string> {
  const resp = (await chrome.runtime.sendMessage({ type: "llm", prompt, system } satisfies LlmRequest)) as LlmResponse;
  if (!resp.ok) throw new Error(`LLM: ${resp.error}`);
  return resp.text.trim();
}

function revealedWords(): string[] {
  // Pinpoint cards live in `.pinpoint__card__container.pinpoint__card__N`.
  // A revealed card has the `.flipped` class; the word itself is inside
  // `.pinpoint__card--clue` (the only child that isn't the "CLUE N" label).
  const containers = $all<HTMLElement>(".pinpoint__card__container.flipped");
  const words: string[] = [];
  for (const c of containers) {
    const clueCard = c.querySelector<HTMLElement>(".pinpoint__card--clue");
    const text = clueCard?.textContent?.trim() ?? "";
    if (text && !/^clue\b/i.test(text)) words.push(text);
  }
  return words;
}

function findInput(): HTMLInputElement | null {
  return (
    $<HTMLInputElement>("input.pinpoint__input") ??
    $<HTMLInputElement>("input[placeholder*='Guess' i]")
  );
}

function findSubmitButton(): HTMLElement | null {
  return $<HTMLElement>(
    ".pinpoint__submit, button[type='submit'], .pinpoint__input-wrapper button",
  );
}

function findSuggestion(text: string): HTMLElement | null {
  const opts = $all<HTMLElement>(
    "[role='option'], .pinpoint__suggestion, .pinpoint__typeahead li, [class*='typeahead'] li, [class*='suggestion']",
  );
  return (
    opts.find((o) => o.textContent?.trim().toLowerCase() === text.toLowerCase()) ??
    opts[0] ??
    null
  );
}

function isGameOver(): boolean {
  // Win indicators across LinkedIn's various states: dedicated game-over panes,
  // share/result buttons that only appear after the game ends, or the input
  // field disappearing entirely.
  if (
    $(".pinpoint__game-over, .pinpoint__solved, .pinpoint__win, [class*='game-over']") ||
    $("[class*='pinpoint'][class*='success']") ||
    $("[class*='pinpoint'][class*='complete']") ||
    $("[class*='pinpoint'][class*='result']") ||
    $("[class*='pinpoint'][class*='share']") ||
    $("button[aria-label*='Share' i], button[aria-label*='Play again' i]")
  ) {
    return true;
  }
  // If the input is gone AND we've seen at least one revealed card, the game
  // has progressed past the playable state — most likely won.
  if (!findInput() && $all<HTMLElement>(".pinpoint__card__container.flipped").length > 0) {
    return true;
  }
  return false;
}

function guessCount(): number {
  // Each filled guess row shows in `.pinpoint__guess` (or similar)
  return $all<HTMLElement>(
    ".pinpoint__guess--filled, [class*='pinpoint'][class*='guess'][class*='filled']",
  ).length;
}

export async function solvePinpoint(): Promise<string> {
  await waitForSelector(".pinpoint__card__container, .pinpoint__input", 8000);

  const system =
    `You play LinkedIn Pinpoint. There are 5 hidden clues that all belong to a common category. Players see one clue at a time and try to name the category in as few reveals as possible. Each wrong guess reveals the next clue.

Examples of valid categories:
  Clues: Lunch, Sand, Mail, Safe deposit, Think outside the
  Category: Words that come before "box"

  Clues: Violin, Guitar, Kite, Tennis racquet, Marionette
  Category: Things with strings

  Clues: Fry, Coddle, Poach, Scramble, Hard-boil
  Category: Ways to prepare eggs

Rules for your answer:
- Reply with ONLY the category — no preamble, no explanation, no quotes.
- Match the style of the examples: a short phrase (typically 3–7 words), specific, often "Words that…", "Things that…", "Ways to…", or a plural noun.
- The category must connect ALL the revealed clues. If you only see 1–2 clues, prefer broad categories that could still work as more clues appear; with 3+ clues, be specific.`;

  const tried = new Set<string>();
  await attachDebugger();
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (isGameOver()) return `solved in ${attempt} guess${attempt === 1 ? "" : "es"}`;
      const words = revealedWords();
      console.log(`[Pinpoint] attempt ${attempt}: revealed words =`, words);
      if (words.length === 0) {
        await SLEEP(400);
        continue;
      }
      const avoid = tried.size
        ? `\n\nThese guesses were wrong, do not repeat them or anything synonymous: ${[...tried].join("; ")}.`
        : "";
      const guess = (
        await callLlm(
          `Clues revealed so far (${words.length}/5): ${words.join(", ")}.${avoid}\n\nWhat is the category?`,
          system,
        )
      )
        .replace(/^["'`]+|["'`]+$/g, "") // strip wrapping quotes
        .replace(/[.!?,;:]+$/g, "")
        .trim();
      tried.add(guess);
      console.log(`[Pinpoint] guess: "${guess}"`);

      const input = findInput();
      if (!input) {
        // Input disappeared between iterations — game ended (typically won)
        // before we could re-check. Treat as solved.
        if (tried.size > 0) return `solved with "${[...tried].pop()}" (input vanished)`;
        throw new Error("Pinpoint: input not found");
      }
      await trustedClick(centerOf(input));
      await SLEEP(120);
      // Clear any existing value first.
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await trustedType(guess);
      await SLEEP(400); // wait for autocomplete to populate

      // Click a matching suggestion if visible; otherwise hit submit button or Enter.
      const sugg = findSuggestion(guess);
      if (sugg) {
        await trustedClick(centerOf(sugg));
      } else {
        const submit = findSubmitButton();
        if (submit) {
          await trustedClick(centerOf(submit));
        } else {
          // Fallback: press Enter via trusted key (CDP not currently wired
          // for "Enter" via trustedType — use a manual key event).
          input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        }
      }
      await SLEEP(800); // wait for board to update / next card to reveal
      if (isGameOver()) return `solved with "${guess}"`;
    }
  } finally {
    await detachDebugger();
  }
  return `gave up after 5 guesses (tried: ${[...tried].join("; ")})`;
}

void guessCount;
