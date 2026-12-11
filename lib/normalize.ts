import { DAYS } from "./format";

/** Trim and collapse runs of whitespace; returns null for empty values. */
export function clean(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

/**
 * US phone numbers as "(408) 555-1234", with any extension as " x12". A leading +1 or 1 is dropped.
 * Anything else (say, a number from another country) is kept as typed.
 */
export function cleanPhone(value: unknown): string | null {
  const s = clean(value);
  if (!s) return null;
  const m = s.match(/^(?:\+?1[\s.-]*)?\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})(?:\s*(?:x|ext\.?|extension|#)\s*(\d+))?$/i);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}${m[4] ? ` x${m[4]}` : ""}` : s;
}

/** Notes that contain no letters or digits (e.g. "`" or "~") are treated as empty. */
export function cleanNotes(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : null;
}

export function parseDay(value: unknown): number | null {
  const s = clean(value)?.toLowerCase();
  if (!s) return null;
  const i = DAYS.findIndex((d) => d.toLowerCase() === s || d.toLowerCase().slice(0, 3) === s.slice(0, 3));
  return i === -1 ? null : i;
}

/** Accepts "7:00 PM", "7pm", "19:00", "noon" → "HH:MM" */
export function parseTime(value: unknown): string | null {
  const s = clean(value)?.toLowerCase();
  if (!s) return null;
  if (s === "noon") return "12:00";
  if (s === "midnight") return "00:00";
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?$/) ?? s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3] === "p" && h < 12) h += 12;
  if (m[3] === "a" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Normalizes a group name for comparison (case, spacing, punctuation). */
export function groupKey(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Formatted address with no street part, e.g. "San Jose, CA, USA" (used for online-only meetings). */
export function isApproximateAddress(address: string | null) {
  if (!address) return true;
  return !/\d/.test(address.split(",")[0]) && address.split(",").length <= 3;
}

export function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function cleanUrl(value: unknown): string | null {
  const s = clean(value);
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return `https://${s}`;
  return s;
}

export function cleanVenmo(value: unknown): string | null {
  const s = clean(value);
  if (!s) return null;
  return s.startsWith("@") ? s : `@${s}`;
}

export function cleanEmail(value: unknown): string | null {
  return clean(value)?.toLowerCase() ?? null;
}

/** GSO / Area service numbers are nine digits, zero-padded. */
export const SERVICE_NUMBER_DIGITS = 9;
export const SERVICE_NUMBER_ERROR = `Pick a group from the list, or type a service number (up to ${SERVICE_NUMBER_DIGITS} digits).`;

/**
 * Pads a service number to nine digits ("123" → "000000123"), ignoring spaces.
 * Empty gives null; anything that isn't 1–9 digits gives undefined (invalid).
 */
export function cleanServiceNumber(value: unknown): string | null | undefined {
  const raw = clean(value)?.replace(/\s+/g, "");
  if (!raw) return null;
  if (!/^\d+$/.test(raw) || raw.length > SERVICE_NUMBER_DIGITS) return undefined;
  return raw.padStart(SERVICE_NUMBER_DIGITS, "0");
}

export const DEFAULT_DURATION = 60;
export const DURATION_ERROR = "Enter how long the meeting runs, in minutes (up to 1440).";

/** "HH:MM" as minutes after midnight. */
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** How many minutes a meeting runs, from its start and end times (past midnight is fine). */
export function durationMinutes(time: string | null | undefined, endTime: string | null | undefined): number | null {
  if (!time || !endTime) return null;
  return (minutesOf(endTime) - minutesOf(time) + 1440) % 1440 || null;
}

/** The end time a meeting starting at `time` and running `minutes` has, as "HH:MM". */
export function endTimeFrom(time: string, minutes: number) {
  const end = (minutesOf(time) + minutes) % 1440;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

/** A length in minutes from a form: null when blank, undefined when it isn't 1–1440 whole minutes. */
export function parseDuration(value: unknown): number | null | undefined {
  const s = clean(value);
  if (!s) return null;
  if (!/^\d+$/.test(s)) return undefined;
  const minutes = Number(s);
  return minutes >= 1 && minutes <= 1440 ? minutes : undefined;
}

/**
 * A meeting's end time from a form that gives its length ("duration", in minutes). Forms from before
 * that may still send an "endTime" instead.
 */
export function readEndTime(form: FormData, time: string | null): { endTime: string | null; error?: string } {
  if (!form.has("duration")) return { endTime: parseTime(form.get("endTime")) };
  const minutes = parseDuration(form.get("duration"));
  if (minutes === undefined) return { endTime: null, error: DURATION_ERROR };
  return { endTime: time && minutes ? endTimeFrom(time, minutes) : null };
}

/** What each check below asks for, shown when a value doesn't look right. */
export const WEBSITE_ERROR = "Enter a web address, like https://example.org.";
export const VENMO_ERROR = "Enter a Venmo username, like @Group-Name: 5–30 letters, numbers, hyphens or underscores.";
export const CASHTAG_ERROR = "Enter a Cash App $cashtag, like $GroupName: up to 20 letters, numbers, hyphens or underscores, with at least one letter.";
export const PAYPAL_ERROR = "Enter a PayPal username, like Group-Name: letters and hyphens only.";

/**
 * A website: an http(s) address whose host has a dot ("example.org" gets "https://").
 * Empty gives null; anything else gives undefined (invalid).
 */
export function checkWebsite(value: unknown): string | null | undefined {
  const s = clean(value);
  if (!s) return null;
  if (/\s/.test(s)) return undefined;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(withScheme);
    if (!/^https?:$/.test(url.protocol)) return undefined;
    if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(url.hostname)) return undefined;
    return withScheme;
  } catch {
    return undefined;
  }
}

/** The handle from a pasted profile link ("venmo.com/u/name", "cash.app/$name"), or the value as is. */
function handleFrom(value: string, host: string) {
  const match = value.match(new RegExp(`^(?:https?://)?(?:www\\.)?${host}/+(?:u/)?([^/?#]+)/?(?:[?#].*)?$`, "i"));
  return match ? decodeURIComponent(match[1]) : value;
}

/** A Venmo username as "@name" (5–30 letters, numbers, hyphens, underscores). Empty null; invalid undefined. */
export function checkVenmo(value: unknown): string | null | undefined {
  const s = clean(value);
  if (!s) return null;
  const name = handleFrom(s, "(?:account\\.)?venmo\\.com").replace(/^@/, "");
  return /^[a-z0-9_-]{5,30}$/i.test(name) ? `@${name}` : undefined;
}

/** A Cash App cashtag as "$name" (up to 20 letters, numbers, hyphens, underscores; one letter at least). */
export function checkCashtag(value: unknown): string | null | undefined {
  const s = clean(value);
  if (!s) return null;
  const name = handleFrom(s, "cash\\.app").replace(/^\$/, "");
  return /^[a-z0-9_-]{1,20}$/i.test(name) && /[a-z]/i.test(name) ? `$${name}` : undefined;
}

/** A PayPal.me username: letters and hyphens. Empty null; invalid undefined. */
export function checkPaypal(value: unknown): string | null | undefined {
  const s = clean(value);
  if (!s) return null;
  const name = handleFrom(s, "paypal\\.me").replace(/^@/, "");
  return /^[a-z]+(-[a-z]+)*$/i.test(name) && name.length <= 30 ? name : undefined;
}

/**
 * The website and 7th Tradition fields of a meeting form, checked. A field the form doesn't have
 * (the public form has no cashtag) comes back null. Problems go into `errors` by field name.
 */
export function readContributionFields(form: FormData, errors: Record<string, string>) {
  const read = (name: string, check: (v: unknown) => string | null | undefined, message: string) => {
    const value = check(form.get(name));
    if (value === undefined) errors[name] = message;
    return value ?? null;
  };
  return {
    website: read("website", checkWebsite, WEBSITE_ERROR),
    venmo: read("venmo", checkVenmo, VENMO_ERROR),
    square: read("square", checkCashtag, CASHTAG_ERROR),
    paypal: read("paypal", checkPaypal, PAYPAL_ERROR),
  };
}
