/**
 * Recipes (staves) for the four house agents: one rune per stage with its settings.
 * The engine runs these numbers; the words shown anywhere come from `describe`.
 * These are configuration examples, not results.
 */
import type { Stage } from "../lib/runes";
import type { HouseAgent } from "../lib/payoff";
import { describe, type Params } from "./runeParams";

export type StrategyId = "protective-put" | "covered-call" | "cash-secured-put" | "straddle";

export interface StaveStep {
  stage: Stage["id"];
  rune: string;
  params: Params;
}

export const settingOf = (step: StaveStep) => describe(step.rune, step.params);

export const STRATEGY_OF: Record<HouseAgent["id"], StrategyId> = {
  skjold: "protective-put",
  skattr: "covered-call",
  vordr: "cash-secured-put",
  ratatoskr: "straddle",
};

/**
 * Which version of the house staves is running. Receipts are sealed per version, so a change
 * of settings starts a new set of daily hashes instead of overwriting the old ones.
 */
export const STAVES_VERSION = {
  id: "v3",
  date: "2026-12-02",
  note: "Engine 2 charges trading costs; settings searched again on Sep–Oct 2026 candles with costs, tested on Nov 2026 (server/scripts/calibrate.ts).",
};

export const STAVES: Record<HouseAgent["id"], StaveStep[]> = {
  skjold: [
    { stage: "ward", rune: "trend-filter", params: { op: "above", window: 48 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 12 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 2 } },
    { stage: "weave", rune: "roll", params: { days: 1 } },
    { stage: "dusk", rune: "target-dte", params: { days: 7 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 3 } },
  ],
  skattr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 20 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.35 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 4000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 90 } },
    { stage: "dusk", rune: "target-dte", params: { days: 7 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 40 } },
  ],
  vordr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 20 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.3 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 4000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 50 } },
    { stage: "dusk", rune: "exit-before-expiry", params: { dte: 7, days: 1 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 3 } },
  ],
  ratatoskr: [
    { stage: "ward", rune: "iv-filter", params: { op: "below", threshold: 40 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 0 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 1 } },
    { stage: "weave", rune: "stop-loss", params: { pct: 20 } },
    { stage: "dusk", rune: "target-dte", params: { days: 14 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 20 } },
  ],
};

/** v2 (2026-12-02, engine 1 without costs), kept for the record. */
export const STAVES_V2: Record<HouseAgent["id"], StaveStep[]> = {
  skjold: [
    { stage: "ward", rune: "trend-filter", params: { op: "above", window: 48 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 12 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 2 } },
    { stage: "weave", rune: "roll", params: { days: 2 } },
    { stage: "dusk", rune: "target-dte", params: { days: 7 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 3 } },
  ],
  skattr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 20 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.15 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 4000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 30 } },
    { stage: "dusk", rune: "target-dte", params: { days: 7 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 40 } },
  ],
  vordr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 20 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.3 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 4000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 30 } },
    { stage: "dusk", rune: "exit-before-expiry", params: { dte: 7, days: 1 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 2 } },
  ],
  ratatoskr: [
    { stage: "ward", rune: "iv-filter", params: { op: "below", threshold: 40 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 0 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 1 } },
    { stage: "weave", rune: "stop-loss", params: { pct: 20 } },
    { stage: "dusk", rune: "target-dte", params: { days: 14 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 20 } },
  ],
};

/** The house staves before calibration (v1, written for the mock XYZ market), kept for the record. */
export const STAVES_V1: Record<HouseAgent["id"], StaveStep[]> = {
  skjold: [
    { stage: "ward", rune: "trend-filter", params: { op: "above", window: 50 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 5 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 1 } },
    { stage: "weave", rune: "roll", params: { days: 3 } },
    { stage: "dusk", rune: "target-dte", params: { days: 14 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 3 } },
  ],
  skattr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 40 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.25 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 4000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 50 } },
    { stage: "dusk", rune: "target-dte", params: { days: 30 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 40 } },
  ],
  vordr: [
    { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 50 } },
    { stage: "mark", rune: "strike-delta", params: { delta: 0.2 } },
    { stage: "lot", rune: "fixed-capital", params: { amount: 5000 } },
    { stage: "weave", rune: "take-profit", params: { pct: 50 } },
    { stage: "dusk", rune: "exit-before-expiry", params: { dte: 14, days: 1 } },
    { stage: "fetter", rune: "daily-drawdown", params: { pct: 2 } },
  ],
  ratatoskr: [
    { stage: "ward", rune: "iv-filter", params: { op: "below", threshold: 30 } },
    { stage: "mark", rune: "strike-distance", params: { pct: 0 } },
    { stage: "lot", rune: "risk-per-position", params: { pct: 0.5 } },
    { stage: "weave", rune: "stop-loss", params: { pct: 40 } },
    { stage: "dusk", rune: "target-dte", params: { days: 21 } },
    { stage: "fetter", rune: "max-exposure", params: { pct: 20 } },
  ],
};
