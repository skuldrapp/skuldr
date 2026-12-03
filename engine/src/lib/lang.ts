export type Lang = "id" | "en";
export const LANGS: Lang[] = ["id", "en"];
/** A string in both product languages. */
export type L10n = Record<Lang, string>;
