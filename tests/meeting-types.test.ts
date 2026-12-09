import { getTypesForLanguage } from "@code4recovery/spec";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  MEETING_TYPES,
  TYPE_SECTIONS,
  exclusivePartner,
  hasLanguage,
  typesProblem,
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

describe("type rules", () => {
  it("pair Open with Closed and Men with Women", () => {
    expect(exclusivePartner("O")).toBe("C");
    expect(exclusivePartner("W")).toBe("M");
    expect(exclusivePartner("D")).toBeUndefined();
  });

  it("reject both of a pair", () => {
    expect(typesProblem(["O", "C", "EN"])).toBe("Choose Open or Closed, not both.");
    expect(typesProblem(["M", "W", "EN"])).toBe("Choose Men or Women, not both.");
    expect(typesProblem(["O", "W", "EN"])).toBeUndefined();
  });

  it("allow up to six types", () => {
    expect(typesProblem(["O", "D", "EN", "X", "XB", "B"])).toBeUndefined();
    expect(typesProblem(["O", "D", "EN", "X", "XB", "B", "BE"])).toBe("Choose up to 6 types.");
  });

  it("let meetings that already have more keep them, but not add any", () => {
    const seven = ["O", "D", "EN", "X", "XB", "B", "BE"];
    expect(typesProblem(seven, seven)).toBeUndefined();
    expect(typesProblem(seven.slice(0, 6), seven)).toBeUndefined();
    expect(typesProblem(seven.slice(0, 6))).toBeUndefined();
    expect(typesProblem([...seven, "ST"], seven)).toMatch(/already has 7 types/);
  });
});
