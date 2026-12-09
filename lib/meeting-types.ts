import { getTypesForLanguage } from "@code4recovery/spec";

// Meeting Guide type codes and their English names, from the official spec package
// (https://github.com/code4recovery/spec). Update the package to pick up new types.
export const MEETING_TYPES: Record<string, string> = getTypesForLanguage("en");

// How the types are grouped in forms.
const SECTIONS: { label: string; codes: string[] }[] = [
  { label: "Who can attend", codes: ["O", "C"] },
  { label: "Format", codes: ["D", "SP", "BE", "B", "12x12", "ST", "TR", "DR", "ABSI", "LS", "LIT", "GR", "MED", "11", "H", "XT"] },
  { label: "Community", codes: ["W", "M", "Y", "SEN", "G", "L", "BI", "T", "NB", "LGBTQ", "POC", "N", "NDG", "DD", "A", "P"] },
  { label: "Features", codes: ["X", "XB", "CF", "BA", "BRK", "CAN", "OUT", "FF", "SM", "AL", "AL-AN", "DB", "POA"] },
  { label: "Status", codes: ["TC"] },
];
const LANGUAGE_AFTER = "Format";

// Every spec code not placed above is a language (the spec has dozens). Unknown codes are dropped.
const placed = new Set(SECTIONS.flatMap((s) => s.codes));
const languageCodes = Object.keys(MEETING_TYPES).filter((code) => !placed.has(code));

/** Type codes that are languages (English, Spanish, American Sign Language, …). Every meeting needs one. */
export const LANGUAGE_CODES: ReadonlySet<string> = new Set(languageCodes);
export const DEFAULT_LANGUAGE = "EN";
export const LANGUAGE_REQUIRED = "Choose at least one language.";

export function hasLanguage(types: readonly string[]) {
  return types.some((code) => LANGUAGE_CODES.has(code));
}

/** Adds English when no language is listed. */
export function withDefaultLanguage(types: readonly string[]) {
  return hasLanguage(types) ? [...types] : [...types, DEFAULT_LANGUAGE].sort();
}

export const TYPE_SECTIONS: { label: string; codes: string[] }[] = SECTIONS.flatMap((section) => {
  const known = { ...section, codes: section.codes.filter((code) => code in MEETING_TYPES) };
  return section.label === LANGUAGE_AFTER ? [known, { label: "Language", codes: languageCodes }] : [known];
});

const byLabel = new Map(
  Object.entries(MEETING_TYPES).map(([code, label]) => [label.toLowerCase(), code]),
);

export function typeCodeFromLabel(label: string): string | undefined {
  return byLabel.get(label.trim().toLowerCase());
}

export function typeLabel(code: string) {
  return MEETING_TYPES[code] ?? code;
}
