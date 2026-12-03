/**
 * The market the engine trades: hourly candles plus the volatility series the option prices use.
 *
 * Two sources build one: `marketFromBars` takes real candles (ETH / USDG from Robinhood Chain,
 * served by the Skuldr server), and `buildMarket` makes the seeded mock "XYZ" series, a random
 * walk with volatility regimes and earnings gaps, used when the server is not reachable.
 */
import { mulberry32 } from "../lib/textcharts";

export const HOURS_PER_YEAR = 24 * 365;
const HOUR = 3_600_000;

export interface Bar {
  /** Bar close time, ms since epoch (UTC) */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Swap volume in US dollars, when known */
  v?: number;
  /** How the candle was built: "swaps" (every swap), "sampled", or "gap" (no swap, carried flat) */
  src?: "swaps" | "sampled" | "gap";
}

export interface Market {
  symbol: string;
  bars: Bar[];
  /** Annualised realised volatility over the last 168 hours, per bar */
  rv: number[];
  /** Modeled implied volatility used for option prices: realised × 1.1, per bar */
  iv: number[];
  /** Where today's realised volatility ranks within the last 30 days, 0–100, per bar */
  ivRank: number[];
  /** Bar indexes at which an earnings report lands */
  earnings: number[];
  /** First bar of the paper-trading window; bars before it are history for backtests */
  liveFrom: number;
  /** True when the bars are real candles from the server; false for the mock series */
  live: boolean;
  /** Where the candles came from, in words */
  source: string;
}

/** Volatility series for any bar list: realised over 168 h, modeled IV, and its 30-day rank. */
function volSeries(bars: Bar[]) {
  const hours = bars.length;
  const logRet = bars.map((b, i) => (i === 0 ? Math.log(b.c / b.o) : Math.log(b.c / bars[i - 1].c)));
  const rv: number[] = new Array(hours);
  const W = 168;
  let sumSq = 0;
  for (let i = 0; i < hours; i++) {
    sumSq += logRet[i] * logRet[i];
    if (i >= W) sumSq -= logRet[i - W] * logRet[i - W];
    const n = Math.min(i + 1, W);
    rv[i] = Math.sqrt((sumSq / n) * HOURS_PER_YEAR);
  }
  const iv = rv.map((v) => Math.min(1.5, Math.max(0.1, v * 1.1)));
  const ivRank = rv.map((v, i) => {
    const from = Math.max(0, i - 719);
    let below = 0;
    for (let k = from; k <= i; k++) if (rv[k] <= v) below++;
    return Math.round((below / (i - from + 1)) * 100);
  });
  return { rv, iv, ivRank };
}

/**
 * A market from real hourly candles. Paper agents trade from the newest candle on, so the
 * live window starts at the last bar and everything before it is backtest history.
 */
export function marketFromBars(symbol: string, bars: Bar[], source: string): Market {
  return { symbol, bars, ...volSeries(bars), earnings: [], liveFrom: bars.length - 1, live: true, source };
}

export function buildMarket(seed = 4663, hours = 24 * 120, start = Date.UTC(2026, 7, 1)): Market {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = Math.max(rnd(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };

  const earnings = [700, 1900, 2620].filter((e) => e < hours);
  const bars: Bar[] = [];
  let price = 100;
  let vol = 0.32;
  let nextRegime = 180;
  const drift = 0.06 / HOURS_PER_YEAR;

  for (let i = 0; i < hours; i++) {
    if (i === nextRegime) {
      vol = 0.22 + rnd() * 0.45;
      nextRegime = i + 150 + Math.floor(rnd() * 200);
    }
    const sigma = vol / Math.sqrt(HOURS_PER_YEAR);
    let r = drift + sigma * gauss();
    if (earnings.includes(i)) r += gauss() * 0.05;
    const o = price;
    const c = o * Math.exp(r);
    const wick = Math.abs(sigma * 0.7 * gauss());
    bars.push({ t: start + (i + 1) * HOUR, o, c, h: Math.max(o, c) * (1 + wick), l: Math.min(o, c) * (1 - wick) });
    price = c;
  }

  return { symbol: "XYZ", bars, ...volSeries(bars), earnings, liveFrom: hours - 24 * 30, live: false, source: "mock data" };
}

let cached: Market | null = null;
/** The one shared market: the server's candles once loaded at start-up, else the mock. */
export function market(): Market {
  if (!cached) cached = buildMarket();
  return cached;
}
export function setMarket(m: Market) {
  cached = m;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Sep 08" in UTC */
export const fmtDay = (t: number) => {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")}`;
};
/** "Sep 08 14:00" in UTC */
export const fmtTime = (t: number) => `${fmtDay(t)} ${String(new Date(t).getUTCHours()).padStart(2, "0")}:00`;
export const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
