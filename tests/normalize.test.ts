import { describe, expect, it } from "vitest";
import { checkCashtag, checkPaypal, checkVenmo, checkWebsite, clean, cleanEmail, cleanNotes, cleanPhone, cleanServiceNumber, cleanUrl, cleanVenmo, durationMinutes, endTimeFrom, groupKey, isApproximateAddress, parseDay, parseTime, readEndTime, slugify } from "@/lib/normalize";
import { dayName, formatDateTime, formatTime, localToUtc, utcToLocal } from "@/lib/format";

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

describe("cleanPhone", () => {
  it("formats US numbers one way", () => {
    for (const v of ["408-243-2132", "(408) 243-2132", "408.243.2132", "4082432132", "+1 408 243 2132", "1-408-243-2132", " (408)243-2132 "]) {
      expect(cleanPhone(v)).toBe("(408) 243-2132");
    }
  });
  it("keeps an extension", () => {
    expect(cleanPhone("408-243-2132 ext. 12")).toBe("(408) 243-2132 x12");
    expect(cleanPhone("408 243 2132 x7")).toBe("(408) 243-2132 x7");
  });
  it("keeps anything else as typed, and empty as null", () => {
    expect(cleanPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
    expect(cleanPhone("555-1234")).toBe("555-1234");
    expect(cleanPhone("  ")).toBeNull();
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

describe("time zones", () => {
  it("shows stored UTC times in California time", () => {
    expect(utcToLocal("2021-12-17 08:00:00")).toBe("2021-12-17 00:00:00");
    expect(utcToLocal("2021-07-01 03:30:00")).toBe("2021-06-30 20:30:00");
    expect(formatDateTime("2021-12-17 08:00:00")).toBe("Dec 17, 2021, 12:00 AM");
  });
  it("stores California times in UTC, across daylight saving time", () => {
    expect(localToUtc("2021-12-17 00:00:00")).toBe("2021-12-17 08:00:00");
    expect(localToUtc("2021-07-01 00:00:00")).toBe("2021-07-01 07:00:00");
    // Midnight on the changeover days is still the old offset.
    expect(localToUtc("2021-03-14 00:00:00")).toBe("2021-03-14 08:00:00");
    expect(localToUtc("2021-11-07 00:00:00")).toBe("2021-11-07 07:00:00");
    expect(utcToLocal(localToUtc("2024-02-29 13:45:00"))).toBe("2024-02-29 13:45:00");
  });
});

describe("meeting length", () => {
  it("turns a start and end time into minutes, past midnight too", () => {
    expect(durationMinutes("19:00", "20:30")).toBe(90);
    expect(durationMinutes("23:30", "00:30")).toBe(60);
    expect(durationMinutes("19:00", null)).toBeNull();
  });
  it("turns a start time and minutes into an end time", () => {
    expect(endTimeFrom("19:00", 60)).toBe("20:00");
    expect(endTimeFrom("23:30", 90)).toBe("01:00");
  });
  it("reads the duration field", () => {
    const form = (duration: string) => {
      const data = new FormData();
      data.set("duration", duration);
      return data;
    };
    expect(readEndTime(form("75"), "18:30")).toEqual({ endTime: "19:45" });
    expect(readEndTime(form(""), "18:30")).toEqual({ endTime: null });
    expect(readEndTime(form("1.5"), "18:30").error).toBeDefined();
    expect(readEndTime(form("0"), "18:30").error).toBeDefined();
    expect(readEndTime(form("60"), null)).toEqual({ endTime: null });
  });
});

describe("website and 7th Tradition fields", () => {
  it("accepts web addresses and adds https:// to bare ones", () => {
    expect(checkWebsite("https://saturdaynitelive.org")).toBe("https://saturdaynitelive.org");
    expect(checkWebsite("sites.google.com/view/sj-secondtradition")).toBe("https://sites.google.com/view/sj-secondtradition");
    expect(checkWebsite("")).toBeNull();
    for (const bad of ["fdjkl kjlsadf", "not-a-site", "ftp://example.org", "javascript:alert(1)", "http://localhost"]) {
      expect(checkWebsite(bad)).toBeUndefined();
    }
  });
  it("accepts Venmo usernames, with or without @, or a profile link", () => {
    expect(checkVenmo("WeCareGroup-Milpitas")).toBe("@WeCareGroup-Milpitas");
    expect(checkVenmo("@GEMD_AA")).toBe("@GEMD_AA");
    expect(checkVenmo("https://venmo.com/u/ODAAT6am")).toBe("@ODAAT6am");
    for (const bad of ["@$aamonarch", "@fads afds", "abc", "a".repeat(31)]) expect(checkVenmo(bad)).toBeUndefined();
  });
  it("accepts Cash App cashtags", () => {
    expect(checkCashtag("$GroupName")).toBe("$GroupName");
    expect(checkCashtag("GroupName")).toBe("$GroupName");
    expect(checkCashtag("https://cash.app/$GroupName")).toBe("$GroupName");
    for (const bad of ["$12345", "$has space", "$" + "a".repeat(21)]) expect(checkCashtag(bad)).toBeUndefined();
  });
  it("accepts PayPal usernames of letters and hyphens", () => {
    expect(checkPaypal("MensBasicAA")).toBe("MensBasicAA");
    expect(checkPaypal("third-tradition")).toBe("third-tradition");
    expect(checkPaypal("paypal.me/carolbuchser")).toBe("carolbuchser");
    for (const bad of ["aaquietstorm@gmail.com", "group1", "-group", "two  words"]) expect(checkPaypal(bad)).toBeUndefined();
  });
});
