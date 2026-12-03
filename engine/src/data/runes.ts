/**
 * The rune library: one rule, one job, a plain name and one glyph.
 * The first 18 glyphs are the Elder Futhark runes not already used as stage marks; the four
 * runes added for ETH (2026-12-02) use Younger Futhark glyphs, so no two collide.
 * Names are our own descriptive names; none come from another product.
 */
import type { L10n } from "../lib/lang";
import type { Stage } from "../lib/runes";

const cp = (code: number) => String.fromCodePoint(code);

export interface Rune {
  id: string;
  stage: Stage["id"];
  glyph: string;
  name: L10n;
  summary: L10n;
}

export const RUNES: Rune[] = [
  // Ward: may the agent open a position at all?
  {
    id: "iv-filter",
    stage: "ward",
    glyph: cp(0x16c1),
    name: { id: "Filter volatilitas", en: "Volatility filter" },
    summary: { id: "Masuk hanya bila IV rank di atas atau di bawah batas.", en: "Enter only when IV rank is above or below a limit." },
  },
  {
    id: "trend-filter",
    stage: "ward",
    glyph: cp(0x16ca),
    name: { id: "Filter tren", en: "Trend filter" },
    summary: { id: "Masuk hanya bila harga di atas atau di bawah rata-ratanya.", en: "Enter only when price is above or below its average." },
  },
  {
    id: "earnings-pause",
    stage: "ward",
    glyph: cp(0x16ba),
    name: { id: "Jeda laporan laba", en: "Earnings pause" },
    summary: { id: "Tidak masuk menjelang laporan laba.", en: "Stay out in the run-up to an earnings report." },
  },
  {
    id: "session-window",
    stage: "ward",
    glyph: cp(0x16c3),
    name: { id: "Jam pasar", en: "Session window" },
    summary: { id: "Masuk hanya di jam yang dipilih.", en: "Enter only during chosen hours." },
  },
  {
    id: "move-pause",
    stage: "ward",
    glyph: cp(0x16c5),
    name: { id: "Jeda setelah lonjakan", en: "Move pause" },
    summary: { id: "Tunggu sebentar setelah harga bergerak tajam dalam satu jam.", en: "Stay out for a while after a sharp hourly move." },
  },
  {
    id: "day-filter",
    stage: "ward",
    glyph: cp(0x16ac),
    name: { id: "Filter hari", en: "Day filter" },
    summary: { id: "Masuk hanya di hari kerja, atau hanya di akhir pekan.", en: "Enter only on weekdays, or only at weekends." },
  },
  // Mark: which strike?
  {
    id: "strike-delta",
    stage: "mark",
    glyph: cp(0x16b7),
    name: { id: "Strike per delta", en: "Strike by delta" },
    summary: { id: "Pilih strike dengan delta terdekat ke target.", en: "Pick the strike whose delta is closest to a target." },
  },
  {
    id: "strike-distance",
    stage: "mark",
    glyph: cp(0x16d6),
    name: { id: "Strike per jarak", en: "Strike by distance" },
    summary: { id: "Pilih strike sekian persen dari harga sekarang.", en: "Pick the strike a set percentage from the current price." },
  },
  {
    id: "strike-premium",
    stage: "mark",
    glyph: cp(0x16b9),
    name: { id: "Strike per premi", en: "Strike by premium" },
    summary: { id: "Pilih strike yang preminya paling dekat ke target.", en: "Pick the strike whose premium is closest to a target." },
  },
  // Lot: how big?
  {
    id: "risk-per-position",
    stage: "lot",
    glyph: cp(0x16d2),
    name: { id: "Risiko per posisi", en: "Risk per position" },
    summary: { id: "Ukuran posisi dari persen modal yang siap hilang.", en: "Size from the share of capital you accept to lose." },
  },
  {
    id: "fixed-capital",
    stage: "lot",
    glyph: cp(0x16a0),
    name: { id: "Modal tetap", en: "Fixed capital" },
    summary: { id: "Pakai jumlah modal yang sama untuk setiap posisi.", en: "Use the same amount of capital for every position." },
  },
  {
    id: "max-contracts",
    stage: "lot",
    glyph: cp(0x16d7),
    name: { id: "Batas kontrak", en: "Contract cap" },
    summary: { id: "Jangan melebihi jumlah kontrak tertentu.", en: "Never exceed a set number of contracts." },
  },
  {
    id: "vol-target",
    stage: "lot",
    glyph: cp(0x16d8),
    name: { id: "Ukuran menurut volatilitas", en: "Volatility-scaled size" },
    summary: { id: "Posisi lebih besar saat volatilitas rendah, lebih kecil saat tinggi.", en: "Hold more when volatility is low and less when it is high." },
  },
  // Weave: manage an open position
  {
    id: "take-profit",
    stage: "weave",
    glyph: cp(0x16a2),
    name: { id: "Ambil untung", en: "Take profit" },
    summary: { id: "Tutup posisi saat untung mencapai target.", en: "Close when profit reaches the target." },
  },
  {
    id: "stop-loss",
    stage: "weave",
    glyph: cp(0x16a6),
    name: { id: "Stop rugi", en: "Stop loss" },
    summary: { id: "Tutup posisi saat rugi mencapai batas.", en: "Close when the loss reaches the limit." },
  },
  {
    id: "trailing-stop",
    stage: "weave",
    glyph: cp(0x16da),
    name: { id: "Stop mengikuti", en: "Trailing stop" },
    summary: { id: "Batas rugi ikut naik saat posisi untung.", en: "The stop moves up as the position gains." },
  },
  {
    id: "roll",
    stage: "weave",
    glyph: cp(0x16c7),
    name: { id: "Roll posisi", en: "Roll" },
    summary: { id: "Pindahkan posisi ke jatuh tempo berikutnya.", en: "Move the position to a later expiry." },
  },
  // Dusk: expiry
  {
    id: "target-dte",
    stage: "dusk",
    glyph: cp(0x16dc),
    name: { id: "Target jatuh tempo", en: "Target expiry" },
    summary: { id: "Pilih jatuh tempo terdekat ke jumlah hari target.", en: "Pick the expiry closest to a target number of days." },
  },
  {
    id: "exit-before-expiry",
    stage: "dusk",
    glyph: cp(0x16a8),
    name: { id: "Keluar sebelum jatuh tempo", en: "Exit before expiry" },
    summary: { id: "Tutup posisi sekian hari sebelum jatuh tempo.", en: "Close a set number of days before expiry." },
  },
  // Fetter: account-wide brakes
  {
    id: "daily-drawdown",
    stage: "fetter",
    glyph: cp(0x16b2),
    name: { id: "Batas rugi harian", en: "Daily loss limit" },
    summary: { id: "Hentikan agen bila rugi hari ini melewati batas.", en: "Halt the agent when today's loss passes the limit." },
  },
  {
    id: "max-exposure",
    stage: "fetter",
    glyph: cp(0x16df),
    name: { id: "Batas eksposur", en: "Exposure cap" },
    summary: { id: "Batasi total modal yang terpakai di semua posisi.", en: "Cap the capital tied up across all positions." },
  },
  {
    id: "peak-drawdown",
    stage: "fetter",
    glyph: cp(0x16e6),
    name: { id: "Rem dari puncak", en: "Peak drawdown halt" },
    summary: { id: "Jeda agen setelah modal turun sekian persen dari titik tertingginya.", en: "Pause the agent after a set fall from its best equity." },
  },
];

export const runeById = (id: string): Rune => {
  const r = RUNES.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown rune ${id}`);
  return r;
};

export const runesForStage = (stage: Stage["id"]) => RUNES.filter((r) => r.stage === stage);
