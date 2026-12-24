/** Matching for all search fields: "Loewenbruecke", "lowenbrucke" and "Löwen-Brücke" are the same. */
export const plain = (text: string) => text.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/([aou])e/g, "$1").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Items with a name that holds the text. Those where a word starts with it come first; otherwise the order stays. */
export function rank<T>(items: T[], namesOf: (item: T) => (string | null | undefined)[], search: string): T[] {
  const text = plain(search);
  if (!text) return [];
  const joined = text.replaceAll(" ", "");
  const [starts, holds]: [T[], T[]] = [[], []];
  for (const item of items) {
    const names = namesOf(item).filter((name) => name != null).map((name) => plain(name!));
    if (names.some((name) => ` ${name}`.includes(` ${text}`))) starts.push(item);
    else if (names.some((name) => name.includes(text) || name.replaceAll(" ", "").includes(joined))) holds.push(item);
  }
  return [...starts, ...holds];
}
