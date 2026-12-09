import { describe, expect, it } from "vitest";
import { matchesSearch, searchWords } from "@/lib/search";

const meeting = searchWords("Up the Creek Tuesday 7:00 PM San Jose Willow Glen Women Open Big Book Grupo Esperanza archived");

describe("meeting search", () => {
  it("matches the start of any word, in any order", () => {
    expect(matchesSearch(meeting, "tuesday")).toBe(true);
    expect(matchesSearch(meeting, "tue")).toBe(true);
    expect(matchesSearch(meeting, "women tuesday")).toBe(true);
    expect(matchesSearch(meeting, "san jose")).toBe(true);
    expect(matchesSearch(meeting, "willow glen big book")).toBe(true);
    expect(matchesSearch(meeting, "7 pm")).toBe(true);
  });

  it("needs every word to match", () => {
    expect(matchesSearch(meeting, "tuesday monday")).toBe(false);
    expect(matchesSearch(meeting, "creek closed")).toBe(false);
  });

  it("doesn't match the middle of a word", () => {
    expect(matchesSearch(meeting, "men")).toBe(false);
    expect(matchesSearch(searchWords("Men"), "men")).toBe(true);
  });

  it("matches type words as whole words only", () => {
    const types = new Set(["men", "women", "open"]);
    const mental = searchWords("Grave Emotional and Mental Disorders Openers");
    expect(matchesSearch(mental, "men", types)).toBe(false);
    expect(matchesSearch(mental, "open", types)).toBe(false);
    expect(matchesSearch(mental, "ment", types)).toBe(true);
    expect(matchesSearch(searchWords("Men's Stag"), "men", types)).toBe(true);
    expect(matchesSearch(meeting, "open women tue", types)).toBe(true);
  });

  it("ignores case, punctuation and accents", () => {
    expect(matchesSearch(searchWords("Grupo Un Día a la Vez"), "DIA")).toBe(true);
    expect(matchesSearch(meeting, "  Up-the-Creek! ")).toBe(true);
    expect(matchesSearch(meeting, "")).toBe(true);
  });
});
