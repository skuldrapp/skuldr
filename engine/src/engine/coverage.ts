/**
 * The data check a backtest window must pass before it runs: enough history before it for the
 * volatility series, and few hours without a swap. Shared by the Backtest page and the tests.
 */
import type { Market } from "./market";

/** Volatility uses 168 hours and its rank 720 hours of earlier candles */
export const WARMUP_HOURS = 720;
export const MAX_GAP_SHARE = 0.02;
export const MAX_GAP_RUN = 6;

/** Whether a window has enough clean history to backtest honestly, and why not if it does not. */
export function coverageOf(m: Market, from: number, to: number) {
  const bars = m.bars.slice(from, to + 1);
  let gaps = 0;
  let sampled = 0;
  let run = 0;
  let longest = 0;
  for (const b of bars) {
    if (b.src === "gap") {
      gaps++;
      run++;
      longest = Math.max(longest, run);
    } else run = 0;
    if (b.src === "sampled") sampled++;
  }
  const warm = from >= WARMUP_HOURS;
  const problems: string[] = [];
  if (!warm) problems.push(`The window starts ${from} hours into the history; volatility and its rank need ${WARMUP_HOURS} hours before it.`);
  if (gaps / bars.length > MAX_GAP_SHARE) problems.push(`${gaps} of ${bars.length} hours had no swap (more than ${MAX_GAP_SHARE * 100}%).`);
  if (longest >= MAX_GAP_RUN) problems.push(`${longest} hours in a row had no swap.`);
  return { ok: problems.length === 0, problems, hours: bars.length, gaps, sampled, longest, warmup: from };
}

