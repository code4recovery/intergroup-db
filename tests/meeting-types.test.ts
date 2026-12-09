import { getTypesForLanguage } from "@code4recovery/spec";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  MEETING_TYPES,
  TYPE_SECTIONS,
  hasLanguage,
  typeCodeFromLabel,
  withDefaultLanguage,
} from "@/lib/meeting-types";

describe("meeting types", () => {
  it("come from the Meeting Guide spec", () => {
    expect(MEETING_TYPES).toEqual(getTypesForLanguage("en"));
    expect(MEETING_TYPES.O).toBe("Open");
    expect(MEETING_TYPES.EN).toBe("English");
  });

  it("are each in exactly one form section", () => {
    const placed = TYPE_SECTIONS.flatMap((s) => s.codes);
    expect(new Set(placed).size).toBe(placed.length);
    expect(new Set(placed)).toEqual(new Set(Object.keys(MEETING_TYPES)));
  });

  it("put languages in the Language section", () => {
    const language = TYPE_SECTIONS.find((s) => s.label === "Language")!;
    expect(language.codes).toEqual(expect.arrayContaining(["EN", "S", "ASL"]));
    expect(language.codes).not.toContain("O");
    expect(LANGUAGE_CODES.has("EN")).toBe(true);
    expect(LANGUAGE_CODES.has("W")).toBe(false);
  });

  it("match sheet labels regardless of case and spacing", () => {
    expect(typeCodeFromLabel("Big Book")).toBe("B");
    expect(typeCodeFromLabel("  wheelchair access ")).toBe("X");
    expect(typeCodeFromLabel("Not a type")).toBeUndefined();
  });
});

describe("languages", () => {
  it("default to English when a meeting lists none", () => {
    expect(DEFAULT_LANGUAGE).toBe("EN");
    expect(withDefaultLanguage(["O", "D"])).toEqual(["D", "EN", "O"]);
  });

  it("are left alone when one is listed", () => {
    expect(hasLanguage(["O", "S"])).toBe(true);
    expect(withDefaultLanguage(["O", "S"])).toEqual(["O", "S"]);
    expect(hasLanguage(["O", "ASL"])).toBe(true);
  });

  it("are missing from types with no language", () => {
    expect(hasLanguage([])).toBe(false);
    expect(hasLanguage(["W", "TC"])).toBe(false);
  });
});
