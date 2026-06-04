import { $, $all, waitForSelector } from "../../dom/wait";
import {
  attachDebugger,
  detachDebugger,
  trustedClick,
  trustedDrag,
  trustedType,
  centerOf,
} from "../../dom/trusted";
import { hamming1, orderLadder } from "../../solvers/crossclimb";
import type { LlmRequest, LlmResponse } from "../../shared/messages";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callLlm(prompt: string, system?: string): Promise<string> {
  const resp = (await chrome.runtime.sendMessage({ type: "llm", prompt, system } satisfies LlmRequest)) as LlmResponse;
  if (!resp.ok) throw new Error(`LLM: ${resp.error}`);
  return resp.text.trim();
}

function middleRows(): HTMLElement[] {
  return $all<HTMLElement>(".crossclimb__guess--middle");
}

function lockRows(): HTMLElement[] {
  return $all<HTMLElement>(".crossclimb__guess--lock");
}

function currentClue(): string {
  const el = $(".crossclimb__clue");
  return el?.textContent?.trim() ?? "";
}

function rowInputs(row: HTMLElement): HTMLInputElement[] {
  return $all<HTMLInputElement>("input.ember-text-field", row);
}

function rowWord(row: HTMLElement): string {
  return rowInputs(row).map((i) => (i.value || "").trim()).join("");
}

async function activateRow(row: HTMLElement): Promise<void> {
  // Click the first input in the row to make it active and update the clue panel.
  const inputs = rowInputs(row);
  const target = inputs[0] ?? row;
  await trustedClick(centerOf(target));
  await SLEEP(120);
}

async function readAllClues(rows: HTMLElement[]): Promise<string[]> {
  const clues: string[] = [];
  for (const row of rows) {
    await activateRow(row);
    const clue = currentClue();
    clues.push(clue);
  }
  return clues;
}

interface BatchSolution {
  middle: string[]; // length = number of middle clues, in clue order
  top: string; // top end-clue answer (filled in Phase 5/6, blank in Phase 2)
  bottom: string; // bottom end-clue answer (filled in Phase 5/6, blank in Phase 2)
}

async function batchSolve(
  middleClues: string[],
  _topClue: string,
  _bottomClue: string,
  wordLen: number,
  feedback?: { prevAnswer: BatchSolution; errors: string[] },
): Promise<BatchSolution> {
  // Phase 2 solves ONLY the middle clues. End clues aren't actually visible at
  // this point in real play — they only reveal after the ladder is correctly
  // arranged. Asking the LLM to guess them now produces hallucinated answers.
  const system = `You solve the MIDDLE rows of LinkedIn's Crossclimb word-ladder puzzle. There are ${middleClues.length} clues. Every answer is EXACTLY ${wordLen} lowercase letters.

PRIMARY GOAL: each answer must CORRECTLY answer its clue. The clue meaning is the most important constraint. A wrong-but-similar word that happens to form a ladder is WORSE than admitting you're unsure.

SECONDARY GOAL: the ${middleClues.length} correct answers, when reordered, must form a Hamming-1 ladder (each adjacent pair in some ordering differs by exactly one letter). Real Crossclimb puzzles are designed so the correct answers form a ladder — if you can't form one, your answers are probably wrong, not the puzzle.

DEFINITION: "Hamming-1" means two words of the same length differ in EXACTLY ONE letter position. Examples: cat↔bat (yes), cat↔cot (yes). NOT: cat↔dog (3 diffs), vine↔tune (v↔t AND i↔u, two diffs).

PROCESS:
1. First, write out the BEST direct answer to each clue (ignoring the ladder constraint). The answer must be a real ${wordLen}-letter English word that genuinely fits the clue's meaning.
2. Then check: do these answers form a Hamming-1 ladder when reordered?
3. If yes → respond with those answers.
4. If no → reconsider the clue you're LEAST confident about (clues with multiple valid answers, e.g. "boat" could be ROWS/OARS/SCOW). Try a synonym that still genuinely answers the clue AND completes the ladder. Never substitute a word that doesn't answer the clue just to force a ladder.

Respond with JSON {"middle":["word1",...]} — no markdown, no explanation. The array MUST list answers in clue order (clue 1's answer first, etc.).`;

  let prompt = `Middle clues, in the order they were shown on screen:\n${middleClues.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n\nReturn JSON: {"middle":["word1",...]}. middle[i] must directly and correctly answer clue i+1.`;

  if (feedback) {
    prompt += `\n\nYour previous attempt was: ${JSON.stringify(feedback.prevAnswer)}\nValidation said:\n${feedback.errors.map((e) => `- ${e}`).join("\n")}\n\nIMPORTANT: do not just shuffle answers around. For EACH clue, re-evaluate whether your answer actually means what the clue describes. If "Traveled by vehicle and not by foot" was answered "DOWN", that's a wrong answer — DOWN doesn't mean traveled-by-vehicle. The correct answer is RODE. Apply this rigor to every clue.`;
  }

  const raw = await callLlm(prompt, system);
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const parsed = JSON.parse(cleaned) as BatchSolution;
  return parsed;
}

function validateSolution(
  s: BatchSolution,
  wordLen: number,
  expectedMiddle: number,
): { errors: string[]; ladder: string[] | null } {
  const errors: string[] = [];
  if (!Array.isArray(s.middle) || s.middle.length !== expectedMiddle) {
    errors.push(`middle: expected ${expectedMiddle} words, got ${s.middle?.length}`);
  }
  for (const w of s.middle ?? []) {
    if (typeof w !== "string" || w.length !== wordLen) errors.push(`middle word "${w}" wrong length`);
  }
  // End clues are validated separately in Phase 5/6 (after they actually reveal).
  // Try to derive a Hamming-1 ladder from the middle words (any order).
  let ladder: string[] | null = null;
  if (errors.length === 0) {
    ladder = orderLadder(s.middle);
    if (!ladder) errors.push(`middle words cannot be arranged into a Hamming-1 ladder: ${s.middle.join(", ")}`);
  }
  return { errors, ladder };
}

async function typeIntoRow(row: HTMLElement, word: string): Promise<void> {
  const inputs = rowInputs(row);
  for (let i = 0; i < inputs.length && i < word.length; i++) {
    await trustedClick(centerOf(inputs[i]));
    await SLEEP(20);
    await trustedType(word[i].toUpperCase());
    await SLEEP(20);
  }
}

export async function solveCrossclimb(): Promise<string> {
  await waitForSelector(".crossclimb__guess--middle, .crossclimb__clue", 8000);

  await attachDebugger();
  try {
    const middles = middleRows();
    if (middles.length === 0) throw new Error("Crossclimb: no middle rows found");
    const wordLen = rowInputs(middles[0]).length;
    if (wordLen === 0) throw new Error(`Crossclimb: row has 0 letter inputs`);
    console.log(`[Crossclimb] ${middles.length} middle rows, ${wordLen}-letter words`);

    // Detect if all middle rows are already filled (lock phase from a prior session).
    // In that case we skip the LLM and go straight to reorder.
    const alreadyTyped = middles.map((r) => rowWord(r).toLowerCase());
    const allFilled = alreadyTyped.every((w) => w.length === wordLen);
    let solution: BatchSolution | null = null;
    let ladder: string[] | null = null;

    if (allFilled) {
      console.log(`[Crossclimb] words already typed:`, alreadyTyped, `— skipping LLM, jumping to reorder`);
      ladder = orderLadder(alreadyTyped);
      if (!ladder) {
        throw new Error(
          `Crossclimb: existing words cannot form a Hamming-1 ladder: ${alreadyTyped.join(", ")}. Reset the puzzle and try again.`,
        );
      }
      // We don't have top/bottom answers — leave them blank; end-clue phase will skip.
      solution = { middle: alreadyTyped, top: "", bottom: "" };
    } else {
      // Phase 1: scan all middle clues by clicking each row.
      const middleClues = await readAllClues(middles);
      console.log(`[Crossclimb] middle clues:`, middleClues);
      if (middleClues.some((c) => !c)) throw new Error("Crossclimb: failed to read all middle clues");

      // (End clues are intentionally NOT read here — they only reveal after
      // the middle ladder is correctly arranged, and reading the placeholder
      // text now would just inject "Fill out the middle..." into the LLM prompt
      // as a fake clue. Ends are handled in Phase 5/6.)

      // Phase 2: solve ONLY the middle clues. End clues will be solved in
      // Phase 5/6 once they actually appear on screen. Retry up to 3 times
      // with feedback if the ladder constraint fails.
      let lastErrors: string[] = [];
      let lastAttempt: BatchSolution | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const cand = await batchSolve(
            middleClues,
            "",
            "",
            wordLen,
            lastAttempt && lastErrors.length ? { prevAnswer: lastAttempt, errors: lastErrors } : undefined,
          );
          const { errors, ladder: lad } = validateSolution(cand, wordLen, middleClues.length);
          if (errors.length === 0 && lad) {
            solution = { ...cand, top: "", bottom: "" }; // ends filled in Phase 5/6
            ladder = lad;
            break;
          }
          lastErrors = errors;
          lastAttempt = cand;
          console.warn(`[Crossclimb] middle invalid (attempt ${attempt}):`, errors, cand);
        } catch (e) {
          lastErrors = [String((e as Error).message)];
          console.warn(`[Crossclimb] middle solve attempt ${attempt} failed:`, e);
        }
      }
      if (!solution || !ladder) {
        throw new Error(`Crossclimb: middle ladder invalid after 3 attempts — ${lastErrors.join("; ")}`);
      }
      console.log(`[Crossclimb] solution:`, solution, `derived ladder:`, ladder);

      // Phase 3: type each clue's answer into its row (clue order).
      const freshMiddles = middleRows();
      for (let i = 0; i < freshMiddles.length; i++) {
        await activateRow(freshMiddles[i]);
        await typeIntoRow(freshMiddles[i], solution.middle[i]);
        await SLEEP(150);
      }
    }

    // Phase 4: reorder middle rows so the visual top-to-bottom order matches
    // the derived ladder.
    const ordered = ladder.map((w) => w.toLowerCase());
    const rowsNow = middleRows();
    // Reorder by re-querying DOM after each drag, since DOM positions shift
    // every time a row moves. Walk target positions top→bottom; for each one,
    // find the row that should be there now and drag it into place. After the
    // drag, re-read row state from the DOM before the next iteration.
    function currentRows(): Array<{ el: HTMLElement; word: string }> {
      return middleRows().map((el) => ({ el, word: rowWord(el).toLowerCase() }));
    }
    console.log(
      `[Crossclimb] reorder: want ladder=`,
      ordered,
      `current rows=`,
      currentRows().map((b) => b.word),
    );
    void rowsNow;
    let dragCount = 0;
    for (let target = 0; target < ordered.length; target++) {
      const want = ordered[target];
      // Re-read DOM every iteration.
      const rows = currentRows();
      const fromIdx = rows.findIndex((x) => x.word === want);
      console.log(
        `[Crossclimb] target=${target} want="${want}" foundAt=${fromIdx} rows=`,
        rows.map((b) => b.word),
      );
      if (fromIdx === -1) {
        console.warn(`[Crossclimb] "${want}" not found in current rows`);
        continue;
      }
      if (fromIdx === target) continue;
      const srcEl = rows[fromIdx].el;
      const dstEl = rows[target].el;
      const dragger = srcEl.querySelector<HTMLElement>(
        ".crossclimb__guess-dragger__left, .crossclimb__guess-dragger",
      );
      const dragStart = dragger ? centerOf(dragger) : centerOf(srcEl);
      // Aim past the destination row's far edge so Ember's sortable inserts
      // the dragged row at the destination position rather than one short.
      // - dragging DOWN (fromIdx < target): aim past dst.bottom
      // - dragging UP   (fromIdx > target): aim past dst.top
      const dstRect = dstEl.getBoundingClientRect();
      const draggingDown = fromIdx < target;
      const dragEnd = {
        x: dstRect.left + dstRect.width / 2,
        y: draggingDown ? dstRect.bottom + 4 : dstRect.top - 4,
      };
      const points = [dragStart, dragEnd];
      console.log(
        `[Crossclimb] drag "${want}" from ${fromIdx} → ${target} (${dragStart.y} → ${dragEnd.y}, ${draggingDown ? "down" : "up"})`,
      );
      await trustedDrag(points, { touch: true, holdMs: 300 });
      await SLEEP(250);
      dragCount++;
    }
    console.log(`[Crossclimb] ${dragCount} reorder drags issued`);

    // Phase 5: fill the two locked end rows.
    // The end of Crossclimb is a SINGLE combined clue that asks for both end
    // words at once (e.g. "Two fruits, one purple, one green or brown — first
    // word may be at the bottom"). Both ends connect to the ladder via Hamming-1.
    let endsFilled = 0;

    const isInstructionText = (s: string) =>
      !s ||
      /now arrange|fill out|change.*one letter|middle rows complete/i.test(s);

    // The real combined end clue always starts with this prefix.
    const isEndClueReady = (s: string) => /\btop\s*\+\s*bottom\s*rows?\s*=/i.test(s);

    // Poll for the combined end clue to appear. LinkedIn only reveals it AFTER
    // the reorder is recognized as correct, which can take a few seconds beyond
    // the last drag's mouseup.
    let endClue = currentClue();
    {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline && !isEndClueReady(endClue)) {
        await SLEEP(300);
        endClue = currentClue();
      }
    }

    // Strip the "The top + bottom rows = " prefix so the LLM sees only the clue body.
    const cleanEndClue = endClue.replace(/^[^=]*=\s*/, "").trim();

    const locksAfter = lockRows();
    if (locksAfter.length >= 2) {
      const rowsFinal = middleRows().map((r) => rowWord(r).toLowerCase());
      const topNeighbor = rowsFinal[0];
      const bottomNeighbor = rowsFinal[rowsFinal.length - 1];
      console.log(
        `[Crossclimb] end clue raw: "${endClue}" | clean: "${cleanEndClue}" | top neighbor=${topNeighbor} bottom neighbor=${bottomNeighbor}`,
      );

      let topAns = solution.top;
      let bottomAns = solution.bottom;

      // If we have a real combined clue, solve both ends in one LLM call so
      // the model can satisfy "two related answers" together. Retry on failure.
      if (isEndClueReady(endClue) && !isInstructionText(cleanEndClue)) {
        const system = `You solve a LinkedIn Crossclimb end-clue puzzle. You are given ONE clue that describes BOTH the top and bottom answers together. Return a JSON object {"top":"word","bottom":"word"} — both lowercase, EXACTLY ${wordLen} letters each. The top answer must differ from "${topNeighbor}" by exactly ONE letter (Hamming distance 1). The bottom answer must differ from "${bottomNeighbor}" by exactly ONE letter. The clue may give a hint about which answer goes where (e.g. "first word at the bottom"). No markdown, no explanation.`;

        let prevBad: { top: string; bottom: string } | null = null;
        let prevReason: string | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          let prompt = `Combined end clue: ${cleanEndClue}\n\nReturn JSON: {"top":"word","bottom":"word"}.\nRemember: top must be Hamming-1 from "${topNeighbor}"; bottom must be Hamming-1 from "${bottomNeighbor}".`;
          if (prevBad) {
            prompt += `\n\nYour previous answer was ${JSON.stringify(prevBad)}, which failed: ${prevReason}. Try different words that satisfy ALL constraints.`;
          }
          try {
            const raw = await callLlm(prompt, system);
            const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
            const parsed = JSON.parse(cleaned) as { top: string; bottom: string };
            const t = (parsed.top || "").toLowerCase().replace(/[^a-z]/g, "");
            const b = (parsed.bottom || "").toLowerCase().replace(/[^a-z]/g, "");
            const tOk = t.length === wordLen && hamming1(t, topNeighbor);
            const bOk = b.length === wordLen && hamming1(b, bottomNeighbor);
            // Try swapped assignment in case LLM put them in the wrong order
            // (the hint "first word may be at the bottom" warns of this).
            const tSwapOk = t.length === wordLen && hamming1(t, bottomNeighbor);
            const bSwapOk = b.length === wordLen && hamming1(b, topNeighbor);
            if (tOk && bOk) {
              topAns = t;
              bottomAns = b;
              break;
            }
            if (tSwapOk && bSwapOk) {
              console.log(`[Crossclimb] end answers swapped to match neighbors`);
              topAns = b;
              bottomAns = t;
              break;
            }
            prevBad = { top: t, bottom: b };
            const reasons: string[] = [];
            if (!tOk) reasons.push(`top "${t}" not Hamming-1 from ${topNeighbor}`);
            if (!bOk) reasons.push(`bottom "${b}" not Hamming-1 from ${bottomNeighbor}`);
            prevReason = reasons.join("; ");
            console.warn(`[Crossclimb] end-clue attempt ${attempt} rejected:`, prevBad, prevReason);
          } catch (e) {
            console.warn(`[Crossclimb] end-clue attempt ${attempt} parse failed:`, e);
          }
        }
        console.log(`[Crossclimb] end answers: top="${topAns}" bottom="${bottomAns}"`);
      }

      if (topAns && topAns.length === wordLen && hamming1(topAns, topNeighbor)) {
        await activateRow(locksAfter[0]);
        await typeIntoRow(locksAfter[0], topAns);
        await SLEEP(150);
        endsFilled++;
      } else if (topAns) {
        console.warn(`[Crossclimb] skipping top: "${topAns}" failed Hamming-1 vs "${topNeighbor}"`);
      }
      if (bottomAns && bottomAns.length === wordLen && hamming1(bottomAns, bottomNeighbor)) {
        await activateRow(locksAfter[1]);
        await typeIntoRow(locksAfter[1], bottomAns);
        endsFilled++;
      } else if (bottomAns) {
        console.warn(
          `[Crossclimb] skipping bottom: "${bottomAns}" failed Hamming-1 vs "${bottomNeighbor}"`,
        );
      }
    }

    return `${ordered.length} middle + ${endsFilled} ends`;
  } finally {
    await detachDebugger();
  }
}

void orderLadder; // re-export safety; kept available for future fallback
