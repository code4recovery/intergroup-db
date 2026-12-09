import { DAYS } from "./format";

/** Trim and collapse runs of whitespace; returns null for empty values. */
export function clean(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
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
