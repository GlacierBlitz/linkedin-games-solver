import { describe, it, expect } from "vitest";
import { hamming1, orderLadder } from "./crossclimb";

describe("hamming1", () => {
  it("true for one-letter diff", () => {
    expect(hamming1("cat", "bat")).toBe(true);
  });
  it("false for identical or >1 diff", () => {
    expect(hamming1("cat", "cat")).toBe(false);
    expect(hamming1("cat", "dog")).toBe(false);
  });
});

describe("orderLadder", () => {
  it("orders a simple ladder", () => {
    const words = ["bat", "cat", "cot", "dot"]; // bat-cat-cot-dot is a valid chain
    const ordered = orderLadder(words);
    expect(ordered).not.toBeNull();
    if (!ordered) return;
    for (let i = 1; i < ordered.length; i++) expect(hamming1(ordered[i - 1], ordered[i])).toBe(true);
  });

  it("returns null when no ladder exists", () => {
    expect(orderLadder(["cat", "dog", "fish"])).toBeNull();
  });
});
