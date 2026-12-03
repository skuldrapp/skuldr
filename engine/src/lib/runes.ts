import type { L10n } from "./lang";

/**
 * Elder Futhark glyphs (Unicode Runic block, U+16A0–U+16F8).
 * Written as code points so the source stays readable in any editor.
 */
const cp = (...codes: number[]) => String.fromCodePoint(...codes);

export const FUTHARK = cp(
  0x16a0, 0x16a2, 0x16a6, 0x16a8, 0x16b1, 0x16b2, 0x16b7, 0x16b9,
  0x16ba, 0x16be, 0x16c1, 0x16c3, 0x16c7, 0x16c8, 0x16c9, 0x16ca,
  0x16cf, 0x16d2, 0x16d6, 0x16d7, 0x16da, 0x16dc, 0x16de, 0x16df,
);

/** "SKULDR" spelled in Elder Futhark: sowilo, kaunan, uruz, laguz, dagaz, raido. */
export const SKULDR_RUNES = cp(0x16ca, 0x16b2, 0x16a2, 0x16da, 0x16de, 0x16b1);

export interface Stage {
  id: "ward" | "mark" | "lot" | "weave" | "dusk" | "fetter";
  name: string;
  /** What the stage decides, in plain words */
  plain: L10n;
  glyph: string;
  runeName: string;
}

export const STAGES: Stage[] = [
  { id: "ward", name: "Ward", plain: { id: "Boleh masuk posisi?", en: "May it enter?" }, glyph: cp(0x16c9), runeName: "Algiz" },
  { id: "mark", name: "Mark", plain: { id: "Pilih strike", en: "Pick the strike" }, glyph: cp(0x16cf), runeName: "Tiwaz" },
  { id: "lot", name: "Lot", plain: { id: "Ukuran posisi", en: "Position size" }, glyph: cp(0x16c8), runeName: "Perthro" },
  { id: "weave", name: "Weave", plain: { id: "Kelola posisi berjalan", en: "Manage the open position" }, glyph: cp(0x16b1), runeName: "Raido" },
  { id: "dusk", name: "Dusk", plain: { id: "Jatuh tempo", en: "Expiry" }, glyph: cp(0x16de), runeName: "Dagaz" },
  { id: "fetter", name: "Fetter", plain: { id: "Rem risiko akun", en: "Account risk brake" }, glyph: cp(0x16be), runeName: "Naudiz" },
];

export const stageById = (id: Stage["id"]): Stage => {
  const s = STAGES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown stage ${id}`);
  return s;
};

/** App sections: plain label first, Norse name second. */
export const SECTIONS = [
  { id: "carve", plain: "Builder", norse: "Carve" },
  { id: "urd", plain: "Backtest", norse: "Urd" },
  { id: "verdandi", plain: "Paper", norse: "Verdandi" },
  { id: "skuld", plain: "Payoff", norse: "Skuld" },
  { id: "muninn", plain: "Log", norse: "Muninn" },
  { id: "ting", plain: "Proof", norse: "Ting" },
] as const;
