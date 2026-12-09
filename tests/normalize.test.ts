import { describe, expect, it } from "vitest";
import { clean, cleanEmail, cleanServiceNumber, cleanNotes, cleanUrl, cleanVenmo, groupKey, isApproximateAddress, parseDay, parseTime, slugify } from "@/lib/normalize";
import { dayName, formatTime } from "@/lib/format";

describe("clean", () => {
  it("trims and collapses whitespace", () => {
    expect(clean("  Big   Book\tStudy ")).toBe("Big Book Study");
  });
  it("returns null for empty values", () => {
    expect(clean("   ")).toBeNull();
    expect(clean(null)).toBeNull();
    expect(clean(undefined)).toBeNull();
  });
});

describe("cleanNotes", () => {
  it("drops notes with no letters or digits", () => {
    expect(cleanNotes("`")).toBeNull();
    expect(cleanNotes(" ~ ")).toBeNull();
  });
  it("keeps line breaks but no more than one blank line", () => {
    expect(cleanNotes("Park in back\r\n\r\n\r\n\r\nSide door")).toBe("Park in back\n\nSide door");
  });
});

describe("parseDay", () => {
  it("reads day names and abbreviations", () => {
    expect(parseDay("Sunday")).toBe(0);
    expect(parseDay("wed")).toBe(3);
    expect(parseDay(" Saturday ")).toBe(6);
  });
  it("returns null for anything else", () => {
    expect(parseDay("someday")).toBeNull();
    expect(parseDay("")).toBeNull();
  });
});

describe("parseTime", () => {
  it.each([
    ["7:00 PM", "19:00"],
    ["7pm", "19:00"],
    ["6:30 a.m.", "06:30"],
    ["12:00 AM", "00:00"],
    ["12:15 PM", "12:15"],
    ["19:30", "19:30"],
    ["noon", "12:00"],
    ["midnight", "00:00"],
  ])("%s → %s", (input, expected) => {
    expect(parseTime(input)).toBe(expected);
  });
  it("rejects impossible or unreadable times", () => {
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime("7:75 pm")).toBeNull();
    expect(parseTime("evening")).toBeNull();
  });
});

describe("groupKey", () => {
  it("ignores case, spacing and punctuation", () => {
    expect(groupKey("Forged From Adversity")).toBe(groupKey("forged  from adversity!"));
    expect(groupKey("10:10 Group")).toBe("10 10 group");
  });
});

describe("isApproximateAddress", () => {
  it("treats a city-only address as approximate", () => {
    expect(isApproximateAddress("San Jose, CA, USA")).toBe(true);
    expect(isApproximateAddress(null)).toBe(true);
  });
  it("treats a street address as exact", () => {
    expect(isApproximateAddress("1122 Fair Ave, San Jose, CA 95125, USA")).toBe(false);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Women’s Big Book Study")).toBe("womens-big-book-study");
    expect(slugify("Círculo de Amor")).toBe("circulo-de-amor");
    expect(slugify("  --Early Bird-- ")).toBe("early-bird");
  });
  it("limits length to 80 characters", () => {
    expect(slugify("a".repeat(200))).toHaveLength(80);
  });
});

describe("contact fields", () => {
  it("adds https:// to bare domains only", () => {
    expect(cleanUrl("aasanjose.org")).toBe("https://aasanjose.org");
    expect(cleanUrl("http://example.org/x")).toBe("http://example.org/x");
    expect(cleanUrl("zoom.us/j/123")).toBe("https://zoom.us/j/123");
  });
  it("prefixes Venmo handles with @", () => {
    expect(cleanVenmo("GroupName")).toBe("@GroupName");
    expect(cleanVenmo("@GroupName")).toBe("@GroupName");
  });
  it("lowercases email", () => {
    expect(cleanEmail(" Office@AASanJose.org ")).toBe("office@aasanjose.org");
  });
});

describe("format", () => {
  it("shows days and 12-hour times", () => {
    expect(dayName(0)).toBe("Sunday");
    expect(dayName(null)).toBe("By appointment");
    expect(formatTime("19:30")).toBe("7:30 PM");
    expect(formatTime("00:05")).toBe("12:05 AM");
    expect(formatTime("12:00")).toBe("12:00 PM");
    expect(formatTime(null)).toBe("");
  });
});

describe("cleanServiceNumber", () => {
  it("pads to nine digits", () => {
    expect(cleanServiceNumber("123")).toBe("000000123");
    expect(cleanServiceNumber(" 123 456 ")).toBe("000123456");
    expect(cleanServiceNumber("000654321")).toBe("000654321");
    expect(cleanServiceNumber("987654321")).toBe("987654321");
  });
  it("treats empty as no number", () => {
    expect(cleanServiceNumber("")).toBeNull();
    expect(cleanServiceNumber("  ")).toBeNull();
    expect(cleanServiceNumber(null)).toBeNull();
  });
  it("rejects anything that isn't 1–9 digits", () => {
    expect(cleanServiceNumber("12a")).toBeUndefined();
    expect(cleanServiceNumber("123-456")).toBeUndefined();
    expect(cleanServiceNumber("1234567890")).toBeUndefined();
  });
});
