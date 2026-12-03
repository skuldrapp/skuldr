/**
 * Settings for each rune: what can be adjusted, its range and default, and how a setting
 * reads as a sentence. The builder renders inputs from this; the landing and the log use
 * `describe` so the words always match the numbers the engine runs.
 */

export type ParamValue = number | string;
export type Params = Record<string, ParamValue>;

export interface RuneParam {
  key: string;
  label: string;
  type: "number" | "select";
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string; label: string }[];
  default: ParamValue;
}

const OP = [
  { value: "above", label: "above" },
  { value: "below", label: "below" },
];

export const RUNE_PARAMS: Record<string, RuneParam[]> = {
  "iv-filter": [
    { key: "op", label: "IV rank is", type: "select", options: OP, default: "above" },
    { key: "threshold", label: "Threshold", type: "number", min: 0, max: 100, step: 5, unit: "rank", default: 40 },
  ],
  "trend-filter": [
    { key: "op", label: "Price is", type: "select", options: OP, default: "above" },
    { key: "window", label: "Average of", type: "number", min: 6, max: 500, step: 1, unit: "hours", default: 50 },
  ],
  "earnings-pause": [{ key: "hours", label: "Stay out for", type: "number", min: 1, max: 168, step: 1, unit: "hours before", default: 24 }],
  "session-window": [
    { key: "from", label: "From", type: "number", min: 0, max: 23, step: 1, unit: ":00 UTC", default: 13 },
    { key: "to", label: "To", type: "number", min: 1, max: 24, step: 1, unit: ":00 UTC", default: 21 },
  ],
  "move-pause": [
    { key: "pct", label: "Hourly move of", type: "number", min: 0.5, max: 10, step: 0.5, unit: "% or more", default: 2 },
    { key: "hours", label: "Stay out for", type: "number", min: 1, max: 48, step: 1, unit: "hours", default: 6 },
  ],
  "day-filter": [
    {
      key: "days",
      label: "Enter on",
      type: "select",
      options: [
        { value: "weekdays", label: "weekdays" },
        { value: "weekends", label: "weekends" },
      ],
      default: "weekdays",
    },
  ],
  "strike-delta": [{ key: "delta", label: "Target delta", type: "number", min: 0.05, max: 0.6, step: 0.05, default: 0.25 }],
  "strike-distance": [{ key: "pct", label: "Distance from price", type: "number", min: 0, max: 30, step: 0.5, unit: "%", default: 5 }],
  "strike-premium": [{ key: "premium", label: "Target premium", type: "number", min: 0.1, max: 10, step: 0.1, unit: "per unit", default: 1 }],
  "risk-per-position": [{ key: "pct", label: "Risk", type: "number", min: 0.1, max: 10, step: 0.1, unit: "% of capital", default: 1 }],
  "fixed-capital": [{ key: "amount", label: "Capital", type: "number", min: 100, max: 100000, step: 100, unit: "per position", default: 2000 }],
  "vol-target": [
    { key: "pct", label: "At the target", type: "number", min: 5, max: 100, step: 5, unit: "% of capital", default: 30 },
    { key: "target", label: "Target volatility", type: "number", min: 20, max: 150, step: 5, unit: "% a year", default: 60 },
  ],
  "max-contracts": [{ key: "max", label: "At most", type: "number", min: 1, max: 1000, step: 1, unit: "units", default: 20 }],
  "take-profit": [{ key: "pct", label: "Close at gain of", type: "number", min: 5, max: 300, step: 5, unit: "% of basis", default: 50 }],
  "stop-loss": [{ key: "pct", label: "Close at loss of", type: "number", min: 5, max: 300, step: 5, unit: "% of basis", default: 50 }],
  "trailing-stop": [{ key: "pct", label: "Give back at most", type: "number", min: 5, max: 100, step: 5, unit: "% of basis", default: 25 }],
  roll: [{ key: "days", label: "Roll when", type: "number", min: 1, max: 30, step: 1, unit: "days left", default: 3 }],
  "target-dte": [{ key: "days", label: "Expiry", type: "number", min: 1, max: 90, step: 1, unit: "days", default: 14 }],
  "exit-before-expiry": [
    { key: "dte", label: "Expiry", type: "number", min: 2, max: 90, step: 1, unit: "days", default: 14 },
    { key: "days", label: "Close", type: "number", min: 0, max: 14, step: 1, unit: "days before", default: 1 },
  ],
  "daily-drawdown": [{ key: "pct", label: "Halt at a daily loss of", type: "number", min: 0.5, max: 20, step: 0.5, unit: "%", default: 3 }],
  "max-exposure": [{ key: "pct", label: "Exposure at most", type: "number", min: 5, max: 100, step: 5, unit: "% of capital", default: 40 }],
  "peak-drawdown": [
    { key: "pct", label: "Fall from the peak", type: "number", min: 2, max: 50, step: 1, unit: "%", default: 10 },
    { key: "days", label: "Pause for", type: "number", min: 1, max: 30, step: 1, unit: "days", default: 7 },
  ],
};

/**
 * Exactly what the engine computes for each rune, in plain words, and whether it does anything on
 * a market that trades around the clock and reports no earnings (ETH). Shown in the rule library.
 */
export const RUNE_NOTES: Record<string, { how: string; eth: "full" | "limited" | "none" }> = {
  "iv-filter": { how: "IV rank is where the latest 168-hour realized volatility ranks among the last 720 hours, from 0 to 100. It is a model, not an option-chain IV: Robinhood Chain has no ETH option market, so implied volatility is modeled as realized × 1.1.", eth: "full" },
  "trend-filter": { how: "Compares the candle's close with the simple average of the last N hourly closes, the current one included.", eth: "full" },
  "earnings-pause": { how: "Stays out for N hours before a known earnings date. ETH reports no earnings, so on ETH this rune never blocks.", eth: "none" },
  "session-window": { how: "Uses the UTC hour at which the candle closes. ETH trades around the clock, so this only narrows the hours the agent may enter.", eth: "limited" },
  "move-pause": { how: "Looks at the last N hourly candles, the current one included. If any closed at least the set percentage away from the close before it, the agent stays out.", eth: "full" },
  "day-filter": { how: "Uses the UTC day of the candle's opening hour. Weekdays are Monday to Friday. ETH trades every day, with thinner volume at weekends.", eth: "full" },
  "strike-delta": { how: "Searches strikes from 60% to 140% of the price, on the strike grid (5 apart above 1,000), for the Black–Scholes delta nearest the target.", eth: "full" },
  "strike-distance": { how: "Rounds price × (1 − distance) for puts, or × (1 + distance) for calls, to the strike grid. Zero means at the money.", eth: "full" },
  "strike-premium": { how: "Searches the strike grid for the modeled premium nearest the target, per unit.", eth: "full" },
  "risk-per-position": { how: "Units = capital × risk ÷ the position's maximum loss per unit, rounded down to 0.01 ETH.", eth: "full" },
  "fixed-capital": { how: "Units = amount ÷ capital per unit: the price for share-backed positions, the strike for a cash-secured put, the premiums for a straddle. Rounded down to 0.01 ETH.", eth: "full" },
  "max-contracts": { how: "At most N units, and never more than capital ÷ capital per unit.", eth: "full" },
  "vol-target": { how: "Puts the set share of capital to work when modeled volatility equals the target, and scales it by target ÷ volatility, at most twice. Rounded down to 0.01 ETH.", eth: "full" },
  "take-profit": { how: "Closes when profit reaches the set share of the position's basis: the premium received for short options, the maximum loss for protected or long ones.", eth: "full" },
  "stop-loss": { how: "Closes when the loss reaches the set share of the position's basis.", eth: "full" },
  "trailing-stop": { how: "After the position has been in profit, closes when it gives back the set share of basis from its best.", eth: "full" },
  roll: { how: "Closes N days before expiry and opens the same plan again on the same candle. Rolling may start at most half the expiry before it.", eth: "full" },
  "target-dte": { how: "Expiry is N × 24 hours after entry. At expiry the position settles at intrinsic value.", eth: "full" },
  "exit-before-expiry": { how: "Opens with an N-day expiry and closes the set number of days before it.", eth: "full" },
  "daily-drawdown": { how: "Checks equity on every candle against the first candle of the UTC day. At the limit the open position closes and entries stop until 00:00 UTC.", eth: "full" },
  "max-exposure": { how: "Trims the size so capital per unit × units stays under the cap.", eth: "full" },
  "peak-drawdown": { how: "Tracks the best equity so far. At the set fall from it, the open position closes and the agent pauses for N days; the peak then restarts from where it stands.", eth: "full" },
};

export function defaultsFor(runeId: string): Params {
  return Object.fromEntries((RUNE_PARAMS[runeId] ?? []).map((p) => [p.key, p.default]));
}

const n = (v: ParamValue) => Number(v);
const days = (d: number) => `${d} day${d === 1 ? "" : "s"}`;
const fmt = (v: number, digits = 0) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** A setting as a short sentence, e.g. "IV rank at least 40". */
export function describe(runeId: string, p: Params): string {
  const q = { ...defaultsFor(runeId), ...p };
  switch (runeId) {
    case "iv-filter":
      return q.op === "above" ? `IV rank at least ${n(q.threshold)}` : `IV rank below ${n(q.threshold)}`;
    case "trend-filter":
      return `Price ${q.op} its ${n(q.window)}-hour average`;
    case "earnings-pause":
      return `Stay out ${n(q.hours)} h before earnings`;
    case "session-window":
      return `Enter ${String(n(q.from)).padStart(2, "0")}:00–${String(n(q.to)).padStart(2, "0")}:00 UTC`;
    case "move-pause":
      return `Stay out ${n(q.hours)} h after a ${fmt(n(q.pct), n(q.pct) % 1 ? 1 : 0)}% hourly move`;
    case "day-filter":
      return q.days === "weekends" ? "Enter at weekends (UTC)" : "Enter on weekdays (UTC)";
    case "vol-target":
      return `${n(q.pct)}% of capital at ${n(q.target)}% volatility, scaled`;
    case "peak-drawdown":
      return `Pause ${n(q.days)} days after a ${n(q.pct)}% fall from the peak`;
    case "strike-delta":
      return `Delta ${fmt(n(q.delta), 2)}`;
    case "strike-distance":
      return n(q.pct) === 0 ? "Strike at the current price" : `${fmt(n(q.pct), n(q.pct) % 1 ? 1 : 0)}% from price`;
    case "strike-premium":
      return `Premium near ${fmt(n(q.premium), 2)}`;
    case "risk-per-position":
      return `Risk ${fmt(n(q.pct), n(q.pct) % 1 ? 1 : 0)}% of capital`;
    case "fixed-capital":
      return `${fmt(n(q.amount))} per position`;
    case "max-contracts":
      return `At most ${n(q.max)} units`;
    case "take-profit":
      return `Close at +${n(q.pct)}% of basis`;
    case "stop-loss":
      return `Close at −${n(q.pct)}% of basis`;
    case "trailing-stop":
      return `Trail ${n(q.pct)}% from the peak`;
    case "roll":
      return `Roll ${days(n(q.days))} before expiry`;
    case "target-dte":
      return `About ${days(n(q.days))}`;
    case "exit-before-expiry":
      return `About ${days(n(q.dte))}, close ${days(n(q.days))} before`;
    case "daily-drawdown":
      return `Halt at a ${fmt(n(q.pct), n(q.pct) % 1 ? 1 : 0)}% daily loss`;
    case "max-exposure":
      return `Exposure at most ${n(q.pct)}% of capital`;
    default:
      return runeId;
  }
}
