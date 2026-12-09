/**
 * Word search for lists: every word typed has to match the start of a word in the thing searched,
 * so "tue women" finds "Tuesday" + "Women", and "men" doesn't find "women". Accents are ignored.
 */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Whether every word of the query starts one of the words. Query words in `wholeWords` (such as the
 * words of type names, so "men" doesn't find "Mental") have to match a whole word instead.
 * An empty query matches everything.
 */
export function matchesSearch(words: string[], query: string, wholeWords: Set<string> = new Set()): boolean {
  return searchWords(query).every((q) => (wholeWords.has(q) ? words.includes(q) : words.some((word) => word.startsWith(q))));
}
